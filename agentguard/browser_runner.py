from agentguard import shop
from agentguard.page_controls import discover_controls
from pathlib import Path
from urllib.parse import urlsplit, urldefrag
from uuid import uuid4

from fastapi import HTTPException
from pydantic import HttpUrl, ValidationError
from playwright.sync_api import (
    sync_playwright,
    expect,
    Error
)

from agentguard.target_policy import validate_browser_target


def fetch_browser_response(route):
    response = route.fetch(
        max_redirects=0,
        timeout=10000
    )

    return response.status, {"response": response}


def get_step_error(step):

    action = step.get("action", "unknown")

    if action == "check_text":
        return (
            f'Could not verify the expected text '
            f'"{step.get("value", "")}".'
        )

    if action == "fill":
        return "Unable to fill the selected input."

    if action == "click":
        return "Unable to click the selected element."

    if action == "press":
        return "Unable to press the specified key."

    return "Browser step failed."


def run_browser_test(
    url,
    steps,
    headless=True,
    slow_mo=0,
    inspect_only=False
):
    results = []
    screenshot_path = None
    blocked_requests = []
    active_step = None

    try:
        target = HttpUrl(url)
        validate_browser_target(target)

        target_url = str(target)
        shopping = target_url == shop.URL
        allowed_origin = urlsplit(target_url).netloc

        def intercept_request(route):
            request = route.request
            parsed = urlsplit(request.url)
            if shopping and not shop.permitted(request):
                if request.is_navigation_request() and request.frame == page.main_frame:
                    blocked_requests.append("Unapproved shopping navigation blocked")
                route.abort()
                return

            if (
                parsed.scheme != "https"
                or parsed.netloc != allowed_origin
            ):
                blocked_requests.append(
                    "Unauthorized network destination blocked"
                )
                route.abort()
                return

            if not shopping and request.is_navigation_request():
                try:
                    validate_browser_target(
                        HttpUrl(urldefrag(request.url).url)
                    )

                except (HTTPException, ValidationError):
                    blocked_requests.append(
                        "Unauthorized browser navigation blocked"
                    )
                    route.abort()
                    return

            try:
                status, response_options = (
                    fetch_browser_response(route)
                )

                if shopping and status >= 400:
                    blocked_requests.append("Store request failed (HTTP %s)" % status)
                    route.abort()
                    return

                if 300 <= status < 400 and status != 304:
                    blocked_requests.append(
                        "Browser redirect blocked"
                    )
                    route.abort()
                    return

                route.fulfill(**response_options)

            except Error:
                blocked_requests.append(
                    "Browser network request failed"
                )

                try:
                    route.abort()
                except Error:
                    pass

        def block_websocket(websocket):
            blocked_requests.append(
                "WebSocket connection blocked"
            )
            websocket.close()

        def check_policy():
            if blocked_requests:
                raise ValueError(blocked_requests[0])

        with sync_playwright() as p:

            browser = p.chromium.launch(
                headless=headless,
                slow_mo=slow_mo
            )

            page = None

            try:
                context = browser.new_context(
                    service_workers="block",
                    accept_downloads=False
                )

                context.route("**/*", intercept_request)

                context.route_web_socket(
                    "**/*",
                    block_websocket
                )

                page = context.new_page()

                page.set_default_timeout(5000)

                page.goto(
                    target_url,
                    timeout=25000 if shopping else 15000
                )

                check_policy()

                if inspect_only:
                    controls = shop.controls(page) if shopping else discover_controls(page)
                    check_policy()

                    return {
                        "url": target_url,
                        "passed": True,
                        "controls": controls
                    }

                for step in steps:

                    active_step = step
                    action = step["action"]

                    if shopping:
                        shop.perform(page, step)

                    elif action == "fill":
                        page.locator(
                            step["selector"]
                        ).fill(step["value"])

                    elif action == "click":
                        page.locator(
                            step["selector"]
                        ).click()

                    elif action == "press":
                        page.locator(
                            step["selector"]
                        ).press(step["value"])

                    elif action == "check_text":
                        expect(
                            page.get_by_text(
                                step["value"],
                                exact=True
                            )
                        ).to_be_visible()

                    else:
                        raise ValueError(
                            f"Unknown action: {action}"
                        )

                    check_policy()

                    results.append({
                        "action": action,
                        "passed": True
                    })

                    active_step = None

                check_policy()

            except (
                Error,
                AssertionError,
                ValueError,
                KeyError
            ):

                if page is not None:
                    try:
                        folder = Path(
                            "artifacts/screenshots"
                        )

                        folder.mkdir(
                            parents=True,
                            exist_ok=True
                        )

                        path = folder / f"{uuid4()}.png"

                        page.screenshot(
                            path=str(path),
                            timeout=5000
                        )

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

    except (
        Error,
        AssertionError,
        ValueError,
        KeyError,
        HTTPException
    ) as error:

        if blocked_requests:
            message = blocked_requests[0]

        elif isinstance(error, HTTPException):
            message = error.detail

        else:
            message = str(error)

        if active_step is not None:

            friendly_error = (
                blocked_requests[0]
                if blocked_requests
                else get_step_error(active_step)
            )

            results.append({
                "action": active_step.get(
                    "action", "unknown"
                ),
                "passed": False,
                "error": friendly_error
            })

        return {
            "url": url,
            "passed": False,
            "steps": results,
            "error": message,
            "screenshot": screenshot_path
        }