import pytest

from pathlib import Path
from unittest.mock import patch

from agentguard.browser_runner import run_browser_test


DEMO_URL = "https://demo.playwright.dev/todomvc/"


DEMO_HTML = """
<html>
    <body>
        <input id="task">

        <button id="add"
            onclick="document.getElementById('output').textContent =
            document.getElementById('task').value">
            Add
        </button>

        <p id="output"></p>
    </body>
</html>
"""


@pytest.fixture(autouse=True)
def browser_environment(monkeypatch, tmp_path):
    monkeypatch.chdir(tmp_path)

    monkeypatch.setenv(
        "ALLOWED_BROWSER_URLS",
        DEMO_URL
    )


@pytest.fixture
def demo_page():
    with patch(
        "agentguard.browser_runner.fetch_browser_response",
        return_value=(
            200,
            {
                "status": 200,
                "content_type": "text/html",
                "body": DEMO_HTML
            }
        )
    ):
        yield DEMO_URL


def test_browser_success(demo_page):

    result = run_browser_test(
        demo_page,
        [
            {
                "action": "fill",
                "selector": "#task",
                "value": "Hello"
            },
            {
                "action": "click",
                "selector": "#add"
            },
            {
                "action": "check_text",
                "value": "Hello"
            }
        ]
    )

    assert result["passed"] is True
    assert len(result["steps"]) == 3


def test_browser_failure(demo_page):

    result = run_browser_test(
        demo_page,
        [
            {
                "action": "check_text",
                "value": "Missing text"
            }
        ]
    )

    assert result["passed"] is False
    assert result["screenshot"] is not None
    assert Path(result["screenshot"]).is_file()


def test_unauthorized_browser_target():

    result = run_browser_test(
        "https://example.com/",
        [
            {
                "action": "check_text",
                "value": "Hello"
            }
        ]
    )

    assert result["passed"] is False
    assert "not authorized" in result["error"]


def test_local_file_rejected():

    result = run_browser_test(
        "file:///demo.html",
        [
            {
                "action": "check_text",
                "value": "Hello"
            }
        ]
    )

    assert result["passed"] is False
    assert result["steps"] == []


def test_browser_redirect_blocked():

    with patch(
        "agentguard.browser_runner.fetch_browser_response",
        return_value=(302, {})
    ):

        result = run_browser_test(
            DEMO_URL,
            [
                {
                    "action": "check_text",
                    "value": "Hello"
                }
            ]
        )

    assert result["passed"] is False
    assert result["error"] == "Browser redirect blocked"


def test_cross_origin_request_blocked():

    html = """
    <html>
        <body>
            <p>Hello</p>
            <img src="https://example.com/image.png">
        </body>
    </html>
    """

    with patch(
        "agentguard.browser_runner.fetch_browser_response",
        return_value=(
            200,
            {
                "status": 200,
                "content_type": "text/html",
                "body": html
            }
        )
    ) as fetch:

        result = run_browser_test(
            DEMO_URL,
            [
                {
                    "action": "check_text",
                    "value": "Hello"
                }
            ]
        )

    assert result["passed"] is False

    assert result["error"] == (
        "Unauthorized network destination blocked"
    )

    for call in fetch.call_args_list:
        assert call.args[0].request.url.startswith(
            "https://demo.playwright.dev/"
        )