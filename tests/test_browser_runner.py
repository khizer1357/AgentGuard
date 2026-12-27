import pytest
from pathlib import Path
from agentguard.browser_runner import run_browser_test


@pytest.fixture
def demo_page(tmp_path):
    file = tmp_path / "demo.html"

    file.write_text("""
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
    """)

    return file.as_uri()


def test_browser_success(demo_page):
    result = run_browser_test(
        demo_page,
        [
            {"action": "fill", "selector": "#task", "value": "Hello"},
            {"action": "click", "selector": "#add"},
            {"action": "check_text", "value": "Hello"}
        ]
    )

    assert result["passed"] is True
    assert len(result["steps"]) == 3


def test_browser_failure(demo_page, tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)

    result = run_browser_test(
        demo_page,
        [
            {"action": "check_text", "value": "Missing text"}
        ]
    )

    assert result["passed"] is False
    assert result["screenshot"] is not None
    assert Path(result["screenshot"]).is_file()