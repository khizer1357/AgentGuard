from types import SimpleNamespace
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from agentguard import guest_workspace as guest, shop
from agentguard.browser_runner import run_browser_test


@pytest.mark.parametrize("url, allowed", [
    (shop.URL, True), (shop.URL+"?search=Blue%20Top", True),
    (shop.URL+"?search=test&x=y", False), (shop.URL+"?search=", False),
    ("https://www.automationexercise.com/view_cart", True),
    ("https://www.automationexercise.com/checkout", False),
    ("https://example.com/products", False),
    ("http://www.automationexercise.com/products", False),
])
def test_shop_navigation(url, allowed):
    req = SimpleNamespace(url=url, method="GET", is_navigation_request=lambda: True)
    assert shop.permitted(req) is allowed


def test_only_blue_top_cart_requests():
    req = SimpleNamespace(method="GET", resource_type="xhr", is_navigation_request=lambda:False)
    for path, ok in [("add_to_cart/1", True), ("delete_cart/1", True),
                     ("add_to_cart/2", False), ("logout", False)]:
        req.url = "https://www.automationexercise.com/"+path
        assert shop.permitted(req) is ok
    req.method = "POST"
    req.url = "https://www.automationexercise.com/add_to_cart/1"
    assert not shop.permitted(req)


def test_guest_limits_and_selectors(monkeypatch, tmp_path):
    monkeypatch.setenv("DEMO_LIMIT_DB", str(tmp_path/"limits.db"))
    client = TestClient(guest.app)
    with patch.object(guest.demo, "run_browser_test", return_value={"passed": True,"steps":[]}) as run:
        for selector, status in [("a",422),(shop.ADD,200),(shop.VIEW,200),(shop.REMOVE,429)]:
            response = client.post("/tests/browser",json={"url":shop.URL,
                "steps":[{"action":"click","selector":selector}]})
            assert response.status_code == status
        assert run.call_count == 2


def test_shop_flow(monkeypatch, tmp_path):
    monkeypatch.chdir(tmp_path)
    monkeypatch.setenv("ALLOWED_BROWSER_URLS", shop.URL)
    def fixture(route):
        path = route.request.url.split(".com")[1]
        if path == "/static/css/font-awesome.min.css":
            return 200, {"status":200,"content_type":"text/css",
                         "body":".fa-times::before {content: '×'}"}
        if path == "/view_cart":
            html = """<link rel="stylesheet" href="/static/css/font-awesome.min.css">
            <section id="cart_items"><div id="product-1"><b>Blue Top</b>
            <a class="cart_quantity_delete" style="display:inline-block"
               onclick="document.querySelector('#empty_cart').hidden=false;this.parentNode.remove()"><i class="fa fa-times"></i></a></div>
            <b hidden id="empty_cart">Cart is empty!</b></section>"""
        else:
            title = "Searched Products" if "search=" in path else "All Products"
            html = f"""<input id="search_product"><button id="submit_search"
            onclick="location.href='/products?search='+document.querySelector('input').value">Search</button>
            <div class="features_items"><h2 class="title">{title}</h2><div class="productinfo">
            <p>Blue Top</p><p hidden>Blue Top</p><button class="add-to-cart" data-product-id="1"
            onclick="document.querySelector('#cartModal').hidden=false">Add</button></div></div>
            <div hidden id="cartModal"><a href="/view_cart">View Cart</a></div>"""
        return 200, {"status":200,"content_type":"text/html","body":html}
    steps = [dict(action="fill",selector=shop.SEARCH,value="Blue Top"),
             dict(action="click",selector=shop.SUBMIT),dict(action="check_text",value="Blue Top"),
             dict(action="click",selector=shop.ADD), dict(action="click",selector=shop.VIEW),
             dict(action="check_text",value="Blue Top"),dict(action="click",selector=shop.REMOVE),
             dict(action="check_text",value="Cart is empty!")]
    with patch("agentguard.browser_runner.fetch_browser_response",side_effect=fixture):
        result = run_browser_test(shop.URL,steps)
        assert result["passed"], result
        assert run_browser_test(shop.URL, [], inspect_only=True)["controls"] == shop.CONTROLS


def test_draft_requires_no_cart_changes(tmp_path, monkeypatch):
    monkeypatch.setenv("DEMO_LIMIT_DB", str(tmp_path/"draft.db"))
    monkeypatch.setenv("GEMINI_API_KEY", "test-only")
    client = TestClient(guest.app)
    data = {"name":"Cart","description":"Verify cart","steps":[
        {"action":"click","selector":shop.ADD},
        {"action":"click","selector":shop.VIEW},
        {"action":"check_text","value":"Blue Top"}]}
    with patch.object(guest.demo, "run_browser_test",
                      return_value={"passed":True,"controls":shop.CONTROLS}) as runner, \
         patch.object(guest, "generate_browser_test", return_value=data) as generate:
        response = client.post("/tests/browser/generate",
                               json={"url":shop.URL,"requirement":"Add Blue Top and verify"})
        assert response.json() == data
        runner.assert_called_once_with(shop.URL, steps=[], inspect_only=True)
        assert generate.call_args.args[1] == shop.CONTROLS


def test_store_icon_policy():
    req = SimpleNamespace(method="GET",resource_type="stylesheet",
                          is_navigation_request=lambda:False)
    req.url = "https://www.automationexercise.com/static/css/font-awesome.min.css"
    assert shop.permitted(req)
    req.url += "?other=1"
    assert not shop.permitted(req)
    req.url = "https://www.automationexercise.com/static/css/other.css"
    assert not shop.permitted(req)
    req.url = "https://example.com/static/css/font-awesome.min.css"
    assert not shop.permitted(req)
