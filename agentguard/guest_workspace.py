"""Guest execution only. The tab owns suites and history. No owner DB imports."""
import os
from typing import Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import Field, model_validator

from agentguard import public_demo as demo, shop
from agentguard.ai_generator import GenerationError, generate_browser_test
from agentguard.page_controls import discover_controls

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
FORM = "https://sample.invalid/feedback"
SELECTORS = {
    shop.URL: set(shop.CONTROLS.values()),
    demo.TODO: {"input.new-todo", ".new-todo", ".toggle", ".toggle-all",
                ".clear-completed", "input.toggle", "button.clear-completed",
                ".todo-list li .toggle", ".todo-list li label", ".todo-list li .destroy"},
    FORM: {"#message", "#submit", "#reset"},
}
HTML = """<!doctype html><html><body>
<label>Message <input id="message"></label>
<button id="submit" onclick="document.querySelector('output').textContent =
'Sent ' + document.querySelector('input').value">Submit</button>
<button id="reset" onclick="document.querySelector('input').value='';
document.querySelector('output').textContent='Cleared'">Reset</button>
<output></output></body></html>"""


@app.exception_handler(RequestValidationError)
async def invalid(request, exc):
    if request.url.path.endswith("/api"):
        reason = "Use a sample JSONPlaceholder post, user or todo (1–10). Send writes only to posts."
    else:
        reason = "Choose a demo template. Check the selector, key and step values."
    return JSONResponse({"detail": reason}, 422)


@app.exception_handler(Exception)
async def failed(request, exc):
    return JSONResponse({"detail": "Sample service unavailable. Try again later."}, 503)


class Api(demo.Strict):
    url: str = Field(pattern=r"^https://jsonplaceholder\.typicode\.com/(posts|(?:posts|users|todos)/(?:[1-9]|10))$")
    method: Literal["GET", "POST", "PATCH", "PUT", "DELETE"] = "GET"
    payload: dict | None = None
    expected_status: int = Field(ge=100, le=599)
    expected_json: dict | None = None
    max_latency: float = Field(default=2, gt=0, le=30)

    @model_validator(mode="after")
    def policy(self):
        if self.url.endswith("/posts") != (self.method == "POST"):
            raise ValueError("POST collection only")
        if self.method != "GET" and "/posts" not in self.url:
            raise ValueError("Posts only")
        if self.method in ("GET", "DELETE") and self.payload is not None:
            raise ValueError("Remove payload")
        return self


class Step(demo.Strict):
    action: Literal["click", "fill", "press", "check_text"]
    selector: str | None = None
    value: str | None = Field(default=None, max_length=200)


class Browser(demo.Strict):
    url: Literal[demo.TODO, FORM, shop.URL]
    steps: list[Step] = Field(min_length=1, max_length=20)

    @model_validator(mode="after")
    def validate_steps(self):
        for s in self.steps:
            if self.url == shop.URL and not shop.valid(s.model_dump()):
                raise ValueError("Invalid shopping step")
            if s.action == "check_text":
                if s.selector:
                    raise ValueError("Text only")
            elif s.selector not in SELECTORS[self.url]:
                raise ValueError("Invalid selector")
            if s.action != "click" and not (s.value or "").strip():
                raise ValueError("Missing text")
            if s.action == "press" and s.value not in {
                "Enter", "Tab", "Space", "Escape", "ArrowUp", "ArrowDown"
            }:
                raise ValueError("Unsupported key")
        return self


class Draft(demo.Strict):
    url: Literal[demo.TODO, FORM, shop.URL]
    requirement: str = Field(min_length=1, max_length=2000)


def feedback(steps, inspect=False):
    # A local sample document in a fresh browser. No form data leaves the page.
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        try:
            page = browser.new_page(service_workers="block")
            page.route("**/*", lambda route: route.abort())
            page.set_default_timeout(2500)
            page.set_content(HTML)
            if inspect:
                return {"passed": True, "controls": discover_controls(page)}
            done = []
            for s in steps:
                try:
                    if s.action == "check_text":
                        page.get_by_text(s.value, exact=True).first.wait_for(state="visible")
                    elif s.action == "press":
                        page.press(s.selector, s.value)
                    elif s.action == "fill":
                        page.fill(s.selector, s.value)
                    else:
                        page.click(s.selector)
                except Exception:
                    done.append({"action": s.action, "passed": False})
                    return {"passed": False, "steps": done}
                done.append({"action": s.action, "passed": True})
            return {"passed": True, "steps": done}
        finally:
            browser.close()


@app.post("/tests/api")
def api(request: Request, body: Api):
    demo.charge(request, "api", 60, 6, 30)
    data = demo.run_api_test(**body.model_dump())
    safe = {key: data.get(key) for key in ("passed", "expected_status", "actual_status",
            "latency", "max_latency", "status_passed", "latency_passed", "json_passed")}
    if data.get("error"):
        safe["error"] = "Sample API unavailable."
    return demo.result({"url": body.url, **safe})


@app.post("/tests/browser")
def browser(request: Request, body: Browser):
    with demo.exclusive():
        demo.charge(request, "browser", 60, 2, 6)
        demo.charge(request, "browser_day", 86400, 12, 100)
        steps = [step.model_dump(exclude_none=True) for step in body.steps]
        data = feedback(body.steps) if body.url == FORM else demo.run_browser_test(body.url, steps)
        safe = {"url": body.url, "passed": data["passed"],
                "steps": [{"action": s["action"], "passed": s["passed"]} for s in data["steps"]]}
        if not data["passed"]:
            safe["error"] = "Check the selected control and expected text."
            if body.url == shop.URL:
                if data.get("error") in shop.REMOVE_ERRORS:
                    safe["error"] = data["error"]
                elif str(data.get("error", "")).startswith(("Store request failed", "Browser network request failed")):
                    safe["error"] = "The practice store did not respond successfully. Try again later."
                else:
                    safe["error"] = "The shopping check failed. Verify the product name and the order of the steps."
        return demo.result(safe)


@app.post("/tests/browser/generate")
def draft(request: Request, body: Draft):
    if not os.getenv("GEMINI_API_KEY", "").strip():
        raise HTTPException(503, "Gemini is off. Use a template or build steps manually.")
    if not body.requirement.strip():
        raise HTTPException(422, "Enter a test goal.")
    with demo.exclusive():
        def debit(kind, per_ip):
            try:
                demo.charge(request, kind, 86400, per_ip, 10)
            except HTTPException as exc:
                raise HTTPException(429, "Daily demo AI limit reached. Use manual steps or try tomorrow.",
                                    headers=exc.headers) from None
        debit("draft", 2)
        page = (feedback([], True) if body.url == FORM else
                demo.run_browser_test(body.url, steps=[], inspect_only=True))
        controls = {k: v for k, v in page.get("controls", {}).items() if v in SELECTORS[body.url]}
        if not page.get("passed") or not controls:
            raise HTTPException(502, "Could not discover controls. Try a template.")
        try:
            data = generate_browser_test(body.requirement, controls,
                                         before_call=lambda: debit("guest_calls", 3))
            Browser(url=body.url, steps=data["steps"])
            return data
        except GenerationError as exc:
            raise HTTPException(exc.status_code, str(exc)) from None
        except ValueError:
            raise HTTPException(422, "Try a shorter task using the available controls.") from None


app.get("/health")(demo.health)
app.post("/tests/llm")(demo.evaluate)
for endpoint in ("/runs", "/suites", "/analytics/summary", "/analytics/regressions"):
    app.get(endpoint)(demo.empty)
