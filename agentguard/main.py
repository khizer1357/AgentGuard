from agentguard.browser_runner import run_browser_test
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, HttpUrl, Field
from typing import Literal

from agentguard.api_runner import run_api_test

app = FastAPI(title="AgentGuard API")


class APITestRequest(BaseModel):
    url: HttpUrl
    expected_status: int = Field(ge=100, le=599)
    max_latency: float = Field(default=2, gt=0)
    expected_json: dict | None = None
    method: Literal["GET", "POST", "PUT", "PATCH", "DELETE"] = "GET"
    payload: dict | None = None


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

    return run_api_test(
        url=str(request.url),
        expected_status=request.expected_status,
        max_latency=request.max_latency,
        expected_json=request.expected_json,
        method=request.method,
        payload=request.payload
    )

class BrowserStep(BaseModel):
    action: Literal["fill", "click", "press", "check_text"]
    selector: str | None = None
    value: str | None = None


class BrowserTestRequest(BaseModel):
    url: HttpUrl
    steps: list[BrowserStep] = Field(min_length=1, max_length=20)

@app.post("/tests/browser")
def execute_browser_test(request: BrowserTestRequest):

    if str(request.url) != "https://demo.playwright.dev/todomvc/":
        raise HTTPException(
            status_code=400,
            detail="Only the practice website is allowed for now"
        )

    return run_browser_test(
        url=str(request.url),
        steps=[
            step.model_dump(exclude_none=True)
            for step in request.steps
        ],
        headless=True
    )