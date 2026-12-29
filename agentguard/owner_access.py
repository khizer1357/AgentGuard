"""Single-owner gate. Use one worker and a trusted TLS proxy outside localhost."""
import hashlib
import hmac
import os
import secrets
import time
from collections import deque
from threading import Lock
from urllib.parse import urlsplit

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, Response
from starlette.concurrency import run_in_threadpool

LIFETIME = 3600


def password_digest(password, salt):
    return hashlib.scrypt(password.encode(), salt=salt, n=2**17, r=8, p=1,
                          maxmem=256 * 1024 * 1024, dklen=32)


def create_gate(private, origin, credential):
    url = urlsplit(origin)
    if (not url.hostname or url.username is not None or url.password is not None
            or origin != f"{url.scheme}://{url.netloc}" or url.scheme not in ("http", "https")
            or (url.scheme == "http" and url.hostname not in ("localhost", "127.0.0.1"))):
        raise ValueError("Set an exact HTTPS origin or use local development.")
    salt, digest = (bytes.fromhex(part) for part in credential.split(":"))
    if len(salt) != 16 or len(digest) != 32:
        raise ValueError("Run setup_owner.py first.")
    secure = url.scheme == "https"
    cookie = "__Secure-ag_owner" if secure else "ag_owner_local"
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, redirect_slashes=False)
    sessions = {}
    attempts = deque()
    slot = Lock()

    def key(request):
        token = request.cookies.get(cookie, "")
        return hashlib.sha256(token.encode()).digest()

    @app.middleware("http")
    async def gate(request: Request, call_next):
        if request.headers.get("host") != url.netloc:
            return Response(status_code=403)
        if request.method not in ("GET", "HEAD"):
            if (request.headers.get("origin") != origin
                    or request.headers.get("sec-fetch-site", "same-origin") != "same-origin"):
                return Response(status_code=403)
        if request.url.path != "/owner/login" or request.method != "POST":
            if sessions.get(key(request), 0) <= time.monotonic():
                return JSONResponse({"detail": "Please sign in."}, status_code=401)
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        return response

    @app.post("/owner/login")
    async def login(request: Request):
        if request.headers.get("content-type", "").split(";")[0] != "application/json":
            return Response(status_code=415)
        now = time.monotonic()
        while attempts and attempts[0] <= now - 60:
            attempts.popleft()
        if len(attempts) >= 5 or not slot.acquire(False):
            return Response(status_code=429, headers={"Retry-After": "60"})
        try:
            attempts.append(now)
            body = bytearray()
            async for part in request.stream():
                if len(body) + len(part) > 2048:
                    return Response(status_code=413)
                body.extend(part)
            import json
            try:
                password = json.loads(body)["password"]
                if not isinstance(password, str) or len(password.encode()) > 512:
                    return Response(status_code=400)
            except (ValueError, TypeError, KeyError, RecursionError):
                return Response(status_code=400)
            computed = await run_in_threadpool(password_digest, password, salt)
            if not hmac.compare_digest(computed, digest):
                return Response(status_code=401)
            token = secrets.token_urlsafe(32)
            sessions.clear()  # One owner session. A new sign-in revokes older sessions.
            sessions[hashlib.sha256(token.encode()).digest()] = time.monotonic() + LIFETIME
            response = Response(status_code=204)
            response.set_cookie(cookie, token, path="/owner", secure=secure,
                                httponly=True, samesite="strict", max_age=LIFETIME)
            return response
        finally:
            slot.release()

    @app.get("/owner/session")
    def session():
        return Response(status_code=204)

    @app.post("/owner/logout")
    async def logout(request: Request):
        sessions.pop(key(request), None)
        response = Response(status_code=204)
        response.delete_cookie(cookie, path="/owner", secure=secure, httponly=True, samesite="strict")
        return response

    app.mount("/owner/api", private)
    return app


def build():
    from agentguard.main import app as private
    return create_gate(private, os.environ["OWNER_ORIGIN"], os.environ["OWNER_CREDENTIAL"])
