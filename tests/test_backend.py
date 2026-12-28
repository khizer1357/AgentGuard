import pytest
from fastapi.testclient import TestClient
from unittest.mock import patch
from agentguard.main import app

client = TestClient(app)


def test_health_endpoint():
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "healthy"}


def test_api_endpoint():
    result = {
        "url": "https://jsonplaceholder.typicode.com/posts/1",
        "passed": True
    }

    with patch(
        "agentguard.main.run_api_test",
        return_value=result
    ) as runner, patch(
        "agentguard.main.save_test_run",
        return_value=123
    ) as saver:

        response = client.post("/tests/api", json={
            "url": result["url"],
            "expected_status": 200
        })

    assert response.status_code == 200
    assert response.json()["passed"] is True
    assert response.json()["run_id"] == 123

    runner.assert_called_once()
    saver.assert_called_once_with("api", result)


def test_browser_endpoint():
    result = {
        "url": "https://demo.playwright.dev/todomvc/",
        "passed": True,
        "steps": [
            {"action": "check_text", "passed": True}
        ]
    }

    with patch(
        "agentguard.main.run_browser_test",
        return_value=result
    ) as runner, patch(
        "agentguard.main.save_test_run",
        return_value=124
    ) as saver:

        response = client.post("/tests/browser", json={
            "url": result["url"],
            "steps": [
                {"action": "check_text", "value": "todos"}
            ]
        })

    assert response.status_code == 200
    assert response.json()["passed"] is True
    assert response.json()["run_id"] == 124

    runner.assert_called_once()
    saver.assert_called_once_with("browser", result)


def test_invalid_status_code():
    response = client.post("/tests/api", json={
        "url": "https://jsonplaceholder.typicode.com/posts/1",
        "expected_status": 999
    })

    assert response.status_code == 422


def test_list_runs():
    with patch(
        "agentguard.main.get_test_runs",
        return_value=[{"id": 4, "passed": True}]
    ) as reader:

        response = client.get("/runs?limit=2&offset=0")

    assert response.status_code == 200
    assert response.json()[0]["id"] == 4
    reader.assert_called_once_with(2, 0)


def test_invalid_pagination():
    response = client.get("/runs?limit=1000")

    assert response.status_code == 422


def test_retrieve_run():
    with patch(
        "agentguard.main.get_test_run",
        return_value={"id": 4, "passed": True, "steps": []}
    ) as reader:

        response = client.get("/runs/4")

    assert response.status_code == 200
    assert response.json()["id"] == 4
    reader.assert_called_once_with(4)


def test_missing_run():
    with patch(
        "agentguard.main.get_test_run",
        return_value=None
    ):
        response = client.get("/runs/99999")

    assert response.status_code == 404
    assert response.json()["detail"] == "Test run not found"


def test_analytics_summary():
    with patch(
        "agentguard.main.get_test_summary",
        return_value=[
            {"test_type": "api", "total_tests": 2}
        ]
    ) as reader:

        response = client.get("/analytics/summary")

    assert response.status_code == 200
    assert response.json()[0]["total_tests"] == 2
    reader.assert_called_once()


@pytest.mark.parametrize(
    "outcomes, expected_rate, expected_gate",
    [
        ([True, True], 100, True),
        ([True, False], 50, False),
        ([False, False], 0, False)
    ]
)
def test_suite_quality_gate(
    outcomes, expected_rate, expected_gate
):

    cases = [{"id": 1}, {"id": 2}]

    results = [
        {"passed": outcome}
        for outcome in outcomes
    ]

    with patch(
        "agentguard.main.get_test_cases",
        return_value=cases
    ), patch(
        "agentguard.main.run_saved_case",
        side_effect=results
    ) as runner:

        response = client.post(
            "/suites/1/run?min_pass_rate=95"
        )

    assert response.status_code == 200
    assert response.json()["pass_rate"] == expected_rate
    assert response.json()["quality_gate_passed"] is expected_gate
    assert runner.call_count == 2


def test_missing_suite():
    with patch(
        "agentguard.main.get_test_cases",
        return_value=None
    ):
        response = client.post("/suites/99999/run")

    assert response.status_code == 404


def test_empty_suite():
    with patch(
        "agentguard.main.get_test_cases",
        return_value=[]
    ):
        response = client.post("/suites/1/run")

    assert response.status_code == 400