"""Public gateway with a loopback-only guest worker."""
import hashlib
import os
import signal
import subprocess
import time

import requests
from fastapi import HTTPException


def charge(request, name, seconds, individual, total):
    # The internal service enforces its own caps even if callers request more.
    address = request.headers.get("x-demo-client") or "shared"
    digest = hashlib.sha256(address.encode()).hexdigest()
    with requests.Session() as http:
        http.trust_env = False
        result = http.post("http://agentguard-backend:8000/internal/debit/" + name,
                           params={"client": digest}, timeout=7, allow_redirects=False)
    if result.status_code == 429:
        raise HTTPException(429, "Demo limit reached. Try again later.",
                            headers={"Retry-After": str(seconds - int(time.time()) % seconds)})
    if result.status_code != 204:
        raise HTTPException(503, "Demo unavailable. Try again later.")


def guest():
    from agentguard import guest_workspace, public_demo
    public_demo.charge = charge
    return guest_workspace.app


if __name__ == "__main__":
    import sys
    processes = []
    def stop(*args):
        raise SystemExit(0)
    signal.signal(signal.SIGTERM, stop)
    try:
        processes.append(subprocess.Popen(
            [sys.executable, "-m", "uvicorn", "web:guest", "--factory",
             "--host", "127.0.0.1", "--port", "8001", "--workers", "1",
             "--no-proxy-headers", "--no-access-log"]))
        processes.append(subprocess.Popen(["/usr/sbin/nginx", "-g", "daemon off;"],
                                          env={"PATH": os.environ["PATH"]}))
        while all(p.poll() is None for p in processes):
            time.sleep(0.5)
        sys.exit(1)
    finally:
        for p in processes:
            if p.poll() is None:
                p.terminate()
        for p in processes:
            try:
                p.wait(timeout=6)
            except subprocess.TimeoutExpired:
                p.kill()
