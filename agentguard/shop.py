"""Scoped Automation Exercise flows. Each run starts with a fresh anonymous cart."""
import re
from urllib.parse import urlsplit, parse_qsl
from playwright.sync_api import expect, Error

URL = "https://www.automationexercise.com/products"
SEARCH = "#search_product"
SUBMIT = "#submit_search"
ADD = '.productinfo .add-to-cart[data-product-id="1"]'
VIEW = '#cartModal a[href="/view_cart"]'
REMOVE = '#product-1 .cart_quantity_delete'
CONTROLS = {
    "product_search_input": SEARCH,
    "submit_search_button": SUBMIT,
    "add_blue_top_to_cart_button": ADD,
    "view_cart_after_adding_link": VIEW,
    "remove_blue_top_in_cart_button": REMOVE,
}
TERM = re.compile(r"[a-zA-Z0-9][a-zA-Z0-9 -]{0,49}")


def permitted(request):
    u = urlsplit(request.url)
    if (u.scheme != "https" or u.netloc != "www.automationexercise.com"
            or request.method != "GET" or u.fragment):
        return False
    if request.is_navigation_request():
        if u.path == "/view_cart":
            return not u.query
        if u.path != "/products":
            return False
        if not u.query:
            return True
        fields = parse_qsl(u.query, keep_blank_values=True)
        return (len(fields) == 1 and fields[0][0] == "search"
                and bool(TERM.fullmatch(fields[0][1])))
    if u.query:
        return False
    if request.resource_type in ("xhr", "fetch"):
        return u.path in ("/add_to_cart/1", "/delete_cart/1")
    # The cart delete link contains only an icon. Without its ::before
    # glyph the link has zero height. Keep the asset allowlist exact.
    return ((request.resource_type == "script" and u.path in
             ("/static/js/jquery.js", "/static/js/cart.js", "/static/js/bootstrap.min.js"))
            or (request.resource_type == "stylesheet" and
                u.path in ("/static/css/bootstrap.min.css", "/static/css/main.css", "/static/css/cart.css",
                            "/static/css/font-awesome.min.css")))


def valid(step):
    selector, value = step.get("selector"), step.get("value")
    action = step.get("action")
    if action == "fill":
        return selector == SEARCH and isinstance(value, str) and bool(TERM.fullmatch(value))
    if action == "click":
        return selector in (ADD, VIEW, REMOVE, SUBMIT) and not value
    return (action == "check_text" and not selector and isinstance(value, str)
            and 0 < len(value.strip()) <= 200)


def controls(page):
    for selector in (SEARCH, SUBMIT, ADD, VIEW):
        expect(page.locator(selector)).to_have_count(1)
    # The delete action is a known next-page control, checked again at use.
    return CONTROLS.copy()


REMOVE_CLICK = "The Blue Top remove button was missing or not clickable."
REMOVE_ROW = "The remove button was clicked, but Blue Top stayed in the cart."
REMOVE_EMPTY = "Blue Top was removed, but the empty cart message did not appear."
REMOVE_ERRORS = (REMOVE_CLICK, REMOVE_ROW, REMOVE_EMPTY)


def perform(page, step):
    if not valid(step):
        raise ValueError("Use a shopping template and a short product name.")
    selector, value = step.get("selector"), step.get("value")
    if step["action"] == "fill":
        page.locator(SEARCH).fill(value)
    elif step["action"] == "check_text":
        cart = urlsplit(page.url).path == "/view_cart"
        if cart:
            scope = page.locator("#cart_items")
        elif page.locator("#cartModal").is_visible():
            scope = page.locator("#cartModal")
        else:
            scope = page.locator(".features_items")
        expect(scope.get_by_text(value, exact=True).filter(visible=True).first).to_be_visible()
    elif selector == SUBMIT:
        term = page.locator(SEARCH).input_value()
        if not TERM.fullmatch(term):
            raise ValueError("Enter a product name first.")
        with page.expect_navigation(wait_until="domcontentloaded", timeout=15000):
            page.locator(SUBMIT).click()
        if parse_qsl(urlsplit(page.url).query) != [("search", term)]:
            raise ValueError("Search did not open the requested results.")
        expect(page.locator(".features_items h2.title")).to_have_text("Searched Products")
    elif selector == ADD:
        page.locator(ADD).click()
        expect(page.locator(VIEW)).to_be_visible(timeout=10000)
    elif selector == VIEW:
        page.locator(VIEW).click()
        page.wait_for_url("https://www.automationexercise.com/view_cart", timeout=15000)
        expect(page.locator("#product-1")).to_be_visible()
    else:
        try:
            page.locator(REMOVE).click(timeout=10000)
        except Error:
            raise ValueError(REMOVE_CLICK) from None
        try:
            expect(page.locator("#product-1")).to_have_count(0, timeout=10000)
        except (Error, AssertionError):
            raise ValueError(REMOVE_ROW) from None
        try:
            expect(page.locator("#empty_cart")).to_be_visible()
        except (Error, AssertionError):
            raise ValueError(REMOVE_EMPTY) from None
