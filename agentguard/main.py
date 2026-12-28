from fastapi import FastAPI, HTTPException, Query
from pydantic import BaseModel, HttpUrl, Field
from typing import Literal

from agentguard.api_runner import run_api_test
from agentguard.browser_runner import run_browser_test
from agentguard.database import (
    save_test_run,
    get_test_runs,
    get_test_run,
    get_test_summary
)

app = FastAPI(title="AgentGuard API")


class APITestRequest(BaseModel):
    url: HttpUrl
    expected_status: int = Field(ge=100, le=599)
    max_latency: float = Field(default=2, gt=0)
    expected_json: dict | None = None
    method: Literal["GET", "POST", "PUT", "PATCH", "DELETE"] = "GET"
    payload: dict | None = None


class BrowserStep(BaseModel):
    action: Literal["fill", "click", "press", "check_text"]
    selector: str | None = None
    value: str | None = None


class BrowserTestRequest(BaseModel):
    url: HttpUrl
    steps: list[BrowserStep] = Field(min_length=1, max_length=20)


@app.get("/")
def home():
    return {"message": "Welcome to AgentGuard"}


@app.get("/health")
def health():
    return {"status": "healthy"}


@app.post("/tests/api")
def execute_api_test(request: APITestRequest):

    if request.url.host != "jsonplaceholder.typicode.com" or request.url.scheme != "https":
        raise HTTPException(
            status_code=400,
            detail="Only the practice API is allowed for now"
        )

    result = run_api_test(
        url=str(request.url),
        expected_status=request.expected_status,
        max_latency=request.max_latency,
        expected_json=request.expected_json,
        method=request.method,
        payload=request.payload
    )

    run_id = save_test_run("api", result)
    return {**result, "run_id": run_id}


@app.post("/tests/browser")
def execute_browser_test(request: BrowserTestRequest):

    if str(request.url) != "https://demo.playwright.dev/todomvc/":
        raise HTTPException(
            status_code=400,
            detail="Only the practice website is allowed for now"
        )

    result = run_browser_test(
        url=str(request.url),
        steps=[
            step.model_dump(exclude_none=True)
            for step in request.steps
        ],
        headless=True
    )

    run_id = save_test_run("browser", result)
    return {**result, "run_id": run_id}

@app.get("/runs")
def list_test_runs(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0)
):
    return get_test_runs(limit, offset)

@app.get("/runs/{run_id}")
def retrieve_test_run(run_id: int):
    result = get_test_run(run_id)

    if result is None:
        raise HTTPException(
            status_code=404,
            detail="Test run not found"
        )

    return result

@app.get("/analytics/summary")
def analytics_summary():
    return get_test_summary()