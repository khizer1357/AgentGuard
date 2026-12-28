from unittest.mock import patch
from fastapi.testclient import TestClient
from agentguard.main import app

client = TestClient(app)


def test_health_endpoint():
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "healthy"}


def test_api_endpoint():
    with patch(
        "agentguard.main.run_api_test",
        return_value={"passed": True}
    ) as runner:

        response = client.post("/tests/api", json={
            "url": "https://jsonplaceholder.typicode.com/posts/1",
            "expected_status": 200
        })

        runner.assert_called_once()

    assert response.status_code == 200
    assert response.json()["passed"] is True


def test_browser_endpoint():
    with patch(
        "agentguard.main.run_browser_test",
        return_value={"passed": True}
    ) as runner:

        response = client.post("/tests/browser", json={
            "url": "https://demo.playwright.dev/todomvc/",
            "steps": [
                {"action": "check_text", "value": "todos"}
            ]
        })

        runner.assert_called_once()

    assert response.status_code == 200
    assert response.json()["passed"] is True


def test_invalid_status_code():
    response = client.post("/tests/api", json={
        "url": "https://jsonplaceholder.typicode.com/posts/1",
        "expected_status": 999
    })

    assert response.status_code == 422