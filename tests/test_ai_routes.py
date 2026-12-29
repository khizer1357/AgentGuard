from unittest.mock import patch
from fastapi import FastAPI
from fastapi.testclient import TestClient
from agentguard import ai_routes as routes

app = FastAPI()
app.include_router(routes.router)
client = TestClient(app)
url = "https://demo.playwright.dev/todomvc/"
path = "/tests/browser/generate"
body = {"url": url, "requirement": "Check for visible text"}


def test_draft_only(monkeypatch):
    monkeypatch.setenv("ALLOWED_BROWSER_URLS", url)
    monkeypatch.setenv("GEMINI_API_KEY", "dummy")
    controls = {"todo_input": "input.new-todo"}
    with patch.object(routes, "run_browser_test", return_value={"passed": True, "controls": controls}) as run, \
         patch.object(routes, "generate_browser_test", return_value={"name": "Demo"}) as generate:
        assert client.post(path, json=body).json() == {"name": "Demo"}
        run.assert_called_once_with(url, steps=[], inspect_only=True)
        generate.assert_called_once_with(body["requirement"], controls)


def test_no_unapproved_targets_or_user_controls(monkeypatch):
    monkeypatch.setenv("ALLOWED_BROWSER_URLS", url)
    monkeypatch.setenv("GEMINI_API_KEY", "dummy")
    with patch.object(routes, "run_browser_test") as run, patch.object(routes, "generate_browser_test") as generate:
        assert client.post(path, json={**body, "url": "https://example.com/"}).status_code == 400
        assert client.post(path, json={**body, "controls": {}}).status_code == 422
        assert client.post(path, json={**body, "requirement": " "}).status_code == 422
        run.assert_not_called()
        generate.assert_not_called()


def test_failed_inspection_stops_generation(monkeypatch):
    monkeypatch.setenv("ALLOWED_BROWSER_URLS", url)
    monkeypatch.setenv("GEMINI_API_KEY", "dummy")
    with patch.object(routes, "run_browser_test", return_value={"passed": False}), \
         patch.object(routes, "generate_browser_test") as generate:
        assert client.post(path, json=body).status_code == 502
        generate.assert_not_called()
