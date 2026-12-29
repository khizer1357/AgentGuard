"""Isolated portfolio demo. Run one worker behind the supplied Nginx proxy."""
import hashlib
import os
import secrets
import sqlite3
import time
from contextlib import closing, contextmanager
from threading import Lock
from typing import Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

from agentguard.ai_generator import GenerationError, generate_browser_test
from agentguard.api_runner import run_api_test
from agentguard.browser_runner import run_browser_test
from agentguard.llm_runner import evaluate_llm_response

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
API = "https://jsonplaceholder.typicode.com/posts/1"
TODO = "https://demo.playwright.dev/todomvc/"
_slot = Lock()


@app.exception_handler(RequestValidationError)
async def invalid(request, exc):
    # Use fixed strings. Never include rejected input or internal diagnostics.
    fields = {item["loc"][1] for item in exc.errors() if len(item["loc"]) > 1}
    path = request.url.path.removeprefix("/api/") if request.url.path.startswith("/api/") else request.url.path.lstrip("/")
    if path == "tests/api":
        if "method" in fields:
            message = "The public demo only allows GET. Choose GET and try again."
        elif "url" in fields:
            message = "The public demo only tests " + API
        elif "payload" in fields:
            message = "Remove the request body. The demo sends a GET request."
        else:
            message = "Use status 100 to 599, a time above 0 up to 30 seconds and a JSON object."
    elif path.startswith("tests/browser"):
        if "url" in fields:
            message = "The public demo only opens " + TODO
        elif "requirement" in fields:
            message = "Describe one task in 1 to 500 characters."
        else:
            message = "Use the three Todo Demo steps with 1 to 120 characters per value."
    else:
        message = "Use up to 10,000 response characters and 30 fields. Check the field types."
    return JSONResponse({"detail": message}, 422)


@app.exception_handler(Exception)
async def unavailable(_request, _error):
    return JSONResponse({"detail": "Demo unavailable. Try again later."}, 503)


def charge(request, name, seconds, individual, total):
    # The internal proxy overwrites this header. Never publish the backend port.
    address = request.headers.get("x-demo-client") or "shared"
    bucket = int(time.time()) // seconds
    with closing(sqlite3.connect(os.environ.get(
            "DEMO_LIMIT_DB", "/home/appuser/limits.sqlite3"), timeout=2)) as db, db:
        db.execute("BEGIN IMMEDIATE")
        db.execute("CREATE TABLE IF NOT EXISTS counters "
                   "(kind TEXT, window INTEGER, who TEXT, n INTEGER, "
                   "PRIMARY KEY(kind,window,who))")
        db.execute("DELETE FROM counters WHERE kind=? AND window<?", (name, bucket))
        db.execute("CREATE TABLE IF NOT EXISTS salt (value BLOB)")
        salt = db.execute("SELECT value FROM salt").fetchone()
        if not salt:
            salt = (secrets.token_bytes(32),)
            db.execute("INSERT INTO salt VALUES (?)", salt)
        key = hashlib.blake2s(address.encode(), key=salt[0]).hexdigest()
        for who, cap in (("global", total), (key, individual)):
            params = (name, bucket, who)
            row = db.execute("SELECT n FROM counters WHERE kind=? AND window=? AND who=?",
                             params).fetchone()
            if row and row[0] >= cap:
                raise HTTPException(429, "Demo limit reached. Try again later.",
                                    headers={"Retry-After": str(max(1, (bucket + 1) * seconds - int(time.time())))})
            db.execute("INSERT INTO counters VALUES (?,?,?,1) "
                       "ON CONFLICT(kind,window,who) DO UPDATE SET n=n+1", params)


@contextmanager
def exclusive():
    if not _slot.acquire(False):
        raise HTTPException(429, "Demo busy. Try again shortly.")
    try:
        yield
    finally:
        _slot.release()


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class Api(Strict):
    url: Literal["https://jsonplaceholder.typicode.com/posts/1"]
    method: Literal["GET"] = "GET"
    expected_status: int = Field(ge=100, le=599)
    max_latency: float = Field(default=2, gt=0, le=30)
    expected_json: dict | None = None
    payload: None = None


class Step(Strict):
    action: Literal["fill", "press", "check_text"]
    selector: Literal["input.new-todo"] | None = None
    value: str = Field(min_length=1, max_length=120)


class Browser(Strict):
    url: Literal["https://demo.playwright.dev/todomvc/"]
    steps: list[Step] = Field(min_length=3, max_length=3)


class Draft(Strict):
    url: Literal["https://demo.playwright.dev/todomvc/"]
    requirement: str = Field(min_length=1, max_length=500)


class Evaluation(Strict):
    response_text: str = Field(min_length=1, max_length=10000)
    required_fields: dict[str, Literal["string", "integer", "number", "boolean",
                                      "object", "array", "null"]] = Field(min_length=1, max_length=30)
    expected_values: dict | None = Field(default=None, max_length=30)


def result(data):
    return {**data, "run_id": secrets.randbelow(900000) + 100000}


@app.get("/health")
def health():
    return {"status": "healthy", "mode": "public-demo",
            "drafts_enabled": bool(os.getenv("GEMINI_API_KEY", "").strip())}


@app.get("/analytics/summary")
@app.get("/analytics/regressions")
@app.get("/runs")
@app.get("/suites")
def empty():
    # No personal records, demo submissions or shared history.
    return []


@app.post("/tests/api")
def api(request: Request, body: Api):
    charge(request, "api", 60, 6, 30)
    data = run_api_test(**body.model_dump())
    safe = {k: data[k] for k in ("passed", "expected_status", "actual_status", "latency",
            "max_latency", "status_passed", "latency_passed", "json_passed")
            if data.get(k) is not None}
    if data.get("error"):
        safe["error"] = "The sample API check failed."
    return result({"url": API, **safe})


@app.post("/tests/browser")
def browser(request: Request, body: Browser):
    a, b, c = body.steps
    if (a.action != "fill" or a.selector is None or b.action != "press"
            or b.selector is None or b.value != "Enter" or c.action != "check_text"
            or c.selector is not None or not a.value.strip() or not c.value.strip()):
        raise HTTPException(400, "Use the three Todo Demo steps. You can edit the task and expected text.")
    with exclusive():
        charge(request, "browser", 60, 2, 6)
        charge(request, "browser_day", 86400, 12, 100)
        data = run_browser_test(TODO, [s.model_dump(exclude_none=True) for s in body.steps])
        safe = {"url": TODO, "passed": data["passed"],
                "steps": [{"action": s["action"], "passed": s["passed"]} for s in data["steps"]]}
        if not data["passed"]:
            safe["error"] = "The demo failed. Check the expected text or retry later."
        return result(safe)


@app.post("/tests/llm")
def evaluate(request: Request, body: Evaluation):
    charge(request, "evaluation", 60, 10, 60)
    return result(evaluate_llm_response(**body.model_dump()))


@app.post("/tests/browser/generate")
def draft(request: Request, body: Draft):
    if not os.getenv("GEMINI_API_KEY", "").strip():
        raise HTTPException(503, "AI is off in this demo. Use the Todo Demo template.")
    with exclusive():
        charge(request, "draft", 86400, 2, 10)
        try:
            data = generate_browser_test(body.requirement, {"todo_input": "input.new-todo"})
        except GenerationError as exc:
            raise HTTPException(exc.status_code, "Draft unavailable. Try the Todo Demo template.") from None
        steps = data["steps"]
        if ([s["action"] for s in steps] != ["fill", "press", "check_text"]
                or steps[1].get("value") != "Enter"
                or any(len(s.get("value", "")) > 120 for s in steps)):
            raise HTTPException(422, "Ask to create one task, press Enter and verify its text.")
        return data
