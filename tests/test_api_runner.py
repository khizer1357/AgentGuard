import requests
from unittest.mock import Mock, patch
from agentguard.api_runner import run_api_test

def test_successful_api_check():
    response = Mock()

    response.status_code = 200
    response.elapsed.total_seconds.return_value = 0.5
    response.json.return_value = {"id": 1}

    with patch("agentguard.api_runner.requests.get", return_value=response):
        result = run_api_test("https://example.com", 200, 2, {"id": 1})

    assert result["passed"] is True

def test_status_failure():
    response = Mock()
    response.status_code = 500
    response.elapsed.total_seconds.return_value = 0.5

    with patch("agentguard.api_runner.requests.get", return_value=response):
        result = run_api_test("https://example.com", 200)

    assert result["passed"] is False
    assert result["status_passed"] is False

def test_latency_failure():
    response = Mock()
    response.status_code = 200
    response.elapsed.total_seconds.return_value = 5

    with patch("agentguard.api_runner.requests.get", return_value=response):
        result = run_api_test("https://example.com", 200, 2)

    assert result["passed"] is False
    assert result["latency_passed"] is False

def test_json_failure():
    response = Mock()
    response.status_code = 200
    response.elapsed.total_seconds.return_value = 0.5
    response.json.return_value = {"id": 1}

    with patch("agentguard.api_runner.requests.get", return_value=response):
        result = run_api_test("https://example.com", 200, 2, {"id": 999})

    assert result["json_passed"] is False
    assert result["passed"] is False

def test_connection_error():
    with patch(
        "agentguard.api_runner.requests.get",
        side_effect=requests.ConnectionError("Connection failed")
    ):
        result = run_api_test("https://example.com", 200)

    assert result["passed"] is False
    assert "error" in result