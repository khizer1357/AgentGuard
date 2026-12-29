"""Review-only test generation for the local AgentGuard dashboard."""
import os
from threading import Lock

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field, HttpUrl

from agentguard.ai_generator import GenerationError, generate_browser_test
from agentguard.browser_runner import run_browser_test
from agentguard.target_policy import validate_browser_target

router = APIRouter()
_slot = Lock()


class DraftRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    url: HttpUrl
    requirement: str = Field(min_length=1, max_length=2000)


@router.post("/tests/browser/generate")
def draft_browser_test(request: DraftRequest):
    validate_browser_target(request.url)
    if not os.getenv("GEMINI_API_KEY", "").strip():
        raise HTTPException(503, "Gemini is not configured in the backend.")
    if not _slot.acquire(blocking=False):
        raise HTTPException(429, "Another draft is being generated. Try again shortly.")
    try:
        page = run_browser_test(str(request.url), steps=[], inspect_only=True)
        if not page.get("passed") or "controls" not in page:
            raise HTTPException(502, "Unable to inspect the page. Check the approved URL and try again.")
        try:
            return generate_browser_test(request.requirement, page["controls"])
        except GenerationError as exc:
            raise HTTPException(exc.status_code, str(exc)) from None
    finally:
        _slot.release()
