from agentguard.llm_runner import evaluate_llm_response
from fastapi import FastAPI, HTTPException, Query
from pydantic import BaseModel, HttpUrl, Field
from typing import Literal
from psycopg.errors import UniqueViolation, ForeignKeyViolation

from agentguard.api_runner import run_api_test
from agentguard.browser_runner import run_browser_test
from agentguard.database import (
    save_test_run,
    get_test_runs,
    get_test_run,
    get_test_summary,
    create_test_suite,
    get_test_suites,
    create_test_case,
    get_test_cases,
    get_test_case,
    get_regression_history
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


class TestSuiteRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    description: str | None = Field(
        default=None, max_length=500
    )


class APITestCaseRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    test_type: Literal["api"]
    configuration: APITestRequest


class BrowserTestCaseRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    test_type: Literal["browser"]
    configuration: BrowserTestRequest


@app.get("/")
def home():
    return {"message": "Welcome to AgentGuard"}


@app.get("/health")
def health():
    return {"status": "healthy"}


def run_api_check(request: APITestRequest):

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


def run_browser_check(request: BrowserTestRequest):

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


@app.post("/tests/api")
def execute_api_test(request: APITestRequest):

    result = run_api_check(request)
    run_id = save_test_run("api", result)

    return {**result, "run_id": run_id}


@app.post("/tests/browser")
def execute_browser_test(request: BrowserTestRequest):

    result = run_browser_check(request)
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


@app.post("/suites", status_code=201)
def add_test_suite(request: TestSuiteRequest):

    try:
        return create_test_suite(
            request.name,
            request.description
        )

    except UniqueViolation:
        raise HTTPException(
            status_code=409,
            detail="A suite with this name already exists"
        )


@app.get("/suites")
def list_test_suites():

    return get_test_suites()


@app.post("/suites/{suite_id}/cases", status_code=201)
def add_test_case(
    suite_id: int,
    request: APITestCaseRequest | BrowserTestCaseRequest
):
    config = request.configuration

    if request.test_type == "api":

        if (
            config.url.host != "jsonplaceholder.typicode.com"
            or config.url.scheme != "https"
        ):
            raise HTTPException(
                status_code=400,
                detail="Only the practice API is allowed for now"
            )

    else:

        if str(config.url) != "https://demo.playwright.dev/todomvc/":
            raise HTTPException(
                status_code=400,
                detail="Only the practice website is allowed for now"
            )

    try:
        return create_test_case(
            suite_id,
            request.name,
            request.test_type,
            config.model_dump(mode="json")
        )

    except ForeignKeyViolation:
        raise HTTPException(
            status_code=404,
            detail="Test suite not found"
        )

    except UniqueViolation:
        raise HTTPException(
            status_code=409,
            detail="A test case with this name already exists in this suite"
        )


@app.get("/suites/{suite_id}/cases")
def list_suite_cases(suite_id: int):

    cases = get_test_cases(suite_id)

    if cases is None:
        raise HTTPException(
            status_code=404,
            detail="Test suite not found"
        )

    return cases


def run_saved_case(case):

    if case["test_type"] == "api":

        request = APITestRequest.model_validate(
            case["configuration"]
        )

        result = run_api_check(request)

    elif case["test_type"] == "browser":

        request = BrowserTestRequest.model_validate(
            case["configuration"]
        )

        result = run_browser_check(request)

    else:
        raise HTTPException(
            status_code=400,
            detail="Unsupported test type"
        )

    run_id = save_test_run(
        case["test_type"],
        result,
        test_case_id=case["id"]
    )

    return {
        **result,
        "run_id": run_id,
        "test_case_id": case["id"],
        "test_name": case["name"]
    }


@app.post("/cases/{case_id}/run")
def execute_saved_test_case(case_id: int):

    case = get_test_case(case_id)

    if case is None:
        raise HTTPException(
            status_code=404,
            detail="Test case not found"
        )

    return run_saved_case(case)


@app.get("/analytics/regressions")
def analytics_regressions(
    limit: int = Query(default=50, ge=1, le=200)
):
    return get_regression_history(limit)


@app.post("/suites/{suite_id}/run")
def execute_test_suite(
    suite_id: int,
    min_pass_rate: float = Query(default=95, ge=0, le=100)
):

    cases = get_test_cases(suite_id)

    if cases is None:
        raise HTTPException(
            status_code=404,
            detail="Test suite not found"
        )

    if not cases:
        raise HTTPException(
            status_code=400,
            detail="Test suite contains no test cases"
        )

    results = []

    for case in cases:
        results.append(run_saved_case(case))

    total = len(results)
    passed = sum(result["passed"] for result in results)
    failed = total - passed
    pass_rate = 100 * passed / total

    return {
        "suite_id": suite_id,
        "total_tests": total,
        "passed_tests": passed,
        "failed_tests": failed,
        "pass_rate": round(pass_rate, 2),
        "required_pass_rate": min_pass_rate,
        "quality_gate_passed": pass_rate >= min_pass_rate,
        "results": results
    }

class LLMEvaluationRequest(BaseModel):
    response_text: str = Field(
        min_length=1,
        max_length=20000
    )

    required_fields: dict[
        str,
        Literal[
            "string",
            "integer",
            "number",
            "boolean",
            "object",
            "array",
            "null"
        ]
    ] = Field(min_length=1, max_length=50)

    expected_values: dict | None = None


@app.post("/tests/llm")
def execute_llm_evaluation(request: LLMEvaluationRequest):

    result = evaluate_llm_response(
        response_text=request.response_text,
        required_fields=request.required_fields,
        expected_values=request.expected_values
    )

    result["url"] = "evaluation://submitted-response"

    run_id = save_test_run("llm", result)

    return {
        **result,
        "run_id": run_id
    }