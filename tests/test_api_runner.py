import pytest
import requests
from unittest.mock import Mock, patch

from agentguard.api_runner import run_api_test


def test_successful_api_check():
    response = Mock()

    response.status_code = 200
    response.elapsed.total_seconds.return_value = 0.5
    response.json.return_value = {"id": 1}

    with patch(
        "agentguard.api_runner.requests.request",
        return_value=response
    ):
        result = run_api_test(
            "https://example.com", 200, 2, {"id": 1}
        )

    assert result["passed"] is True


def test_status_failure():
    response = Mock()
    response.status_code = 500
    response.elapsed.total_seconds.return_value = 0.5

    with patch(
        "agentguard.api_runner.requests.request",
        return_value=response
    ):
        result = run_api_test("https://example.com", 200)

    assert result["passed"] is False
    assert result["status_passed"] is False


def test_latency_failure():
    response = Mock()
    response.status_code = 200
    response.elapsed.total_seconds.return_value = 5

    with patch(
        "agentguard.api_runner.requests.request",
        return_value=response
    ):
        result = run_api_test("https://example.com", 200, 2)

    assert result["passed"] is False
    assert result["latency_passed"] is False


def test_json_failure():
    response = Mock()
    response.status_code = 200
    response.elapsed.total_seconds.return_value = 0.5
    response.json.return_value = {"id": 1}

    with patch(
        "agentguard.api_runner.requests.request",
        return_value=response
    ):
        result = run_api_test(
            "https://example.com", 200, 2, {"id": 999}
        )

    assert result["json_passed"] is False
    assert result["passed"] is False


def test_connection_error():
    with patch(
        "agentguard.api_runner.requests.request",
        side_effect=requests.ConnectionError(
            "Connection failed"
        )
    ):
        result = run_api_test("https://example.com", 200)

    assert result["passed"] is False
    assert "error" in result


@pytest.mark.parametrize("method, status, payload", [
    ("POST", 201, {"title": "New post"}),
    ("PUT", 200, {"title": "Updated post"}),
    ("PATCH", 200, {"title": "Edited post"}),
    ("DELETE", 200, None)
])
def test_http_methods(method, status, payload):
    response = Mock()
    response.status_code = status
    response.elapsed.total_seconds.return_value = 0.5

    with patch(
        "agentguard.api_runner.requests.request",
        return_value=response
    ) as mock_request:

        result = run_api_test(
            "https://example.com/posts/1",
            status,
            method=method,
            payload=payload
        )

        mock_request.assert_called_once_with(
            method,
            "https://example.com/posts/1",
            json=payload,
            timeout=10,
            allow_redirects=False
        )

    assert result["passed"] is True


def test_redirect_not_followed():
    response = Mock()
    response.status_code = 302
    response.elapsed.total_seconds.return_value = 0.2

    with patch(
        "agentguard.api_runner.requests.request",
        return_value=response
    ) as mock_request:

        result = run_api_test(
            "https://example.com/posts/1",
            expected_status=200
        )

    assert result["actual_status"] == 302
    assert result["status_passed"] is False
    assert result["passed"] is False

    mock_request.assert_called_once_with(
        "GET",
        "https://example.com/posts/1",
        json=None,
        timeout=10,
        allow_redirects=False
    )