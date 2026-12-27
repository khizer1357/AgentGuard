from pathlib import Path
from uuid import uuid4
from playwright.sync_api import sync_playwright, expect, Error


def run_browser_test(url, steps, headless=True, slow_mo=0):
    results = []
    screenshot_path = None

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                headless=headless,
                slow_mo=slow_mo
            )

            page = None

            try:
                page = browser.new_page()
                page.set_default_timeout(5000)
                page.goto(url, timeout=10000)

                for step in steps:
                    action = step["action"]

                    if action == "fill":
                        page.locator(step["selector"]).fill(step["value"])

                    elif action == "click":
                        page.locator(step["selector"]).click()

                    elif action == "press":
                        page.locator(step["selector"]).press(step["value"])

                    elif action == "check_text":
                        expect(
                            page.get_by_text(step["value"], exact=True)
                        ).to_be_visible()

                    else:
                        raise ValueError(f"Unknown action: {action}")

                    results.append({
                        "action": action,
                        "passed": True
                    })

            except (Error, AssertionError, ValueError, KeyError):

                if page is not None:
                    try:
                        folder = Path("artifacts/screenshots")
                        folder.mkdir(parents=True, exist_ok=True)

                        path = folder / f"{uuid4()}.png"
                        page.screenshot(path=str(path))
                        screenshot_path = str(path)

                    except (Error, OSError):
                        pass

                raise

            finally:
                browser.close()

        return {
            "url": url,
            "passed": True,
            "steps": results
        }

    except (Error, AssertionError, ValueError, KeyError) as error:
        return {
            "url": url,
            "passed": False,
            "steps": results,
            "error": str(error),
            "screenshot": screenshot_path
        }