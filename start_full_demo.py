"""Rebuild the combined local app. Secrets stay in the process environment."""
import os
import subprocess
import sys
from pathlib import Path

from dotenv import dotenv_values
import httpx

os.chdir(Path(__file__).resolve().parent)
env = os.environ.copy()
values = dotenv_values(".env")
key = env.get("DEMO_GEMINI_KEY") or values.get("DEMO_GEMINI_KEY")
if not key and "--share-key" in sys.argv:
    key = env.get("GEMINI_API_KEY") or values.get("GEMINI_API_KEY")
env["DEMO_GEMINI_KEY"] = key or ""
if not key:
    print("No demo key. Manual testing is available. Gemini drafts are off.", flush=True)
compose = ["docker","compose","-f","compose.yaml","-f","compose.access.yaml"]


def run(*args):
    subprocess.run(args, env=env, check=True)


run(sys.executable, "-m", "pytest", "-q", "tests/test_guest_workspace.py",
    "tests/test_ai_retries.py", "tests/test_ai_generator.py")
run("sh","start_access.sh")
run(*compose, "exec","-T","demo","python","-c", """
from agentguard.guest_workspace import feedback, Step
controls = feedback([],True)['controls']
assert '#message' in controls.values() and '#submit' in controls.values(), controls
steps = [Step(action='fill',selector='#message',value='Hello'),
         Step(action='click',selector='#submit'),
         Step(action='check_text',value='Sent Hello')]
assert feedback(steps)['passed']
print('Chromium feedback check passed.')
""")
r = httpx.get("http://localhost:8080/api/health", trust_env=False)
r.raise_for_status()
assert r.json()["mode"] == "public-demo"
assert r.json()["drafts_enabled"] == bool(key)
print("Gemini key configured:",bool(key))
print("Open http://localhost:8080/#browser and refresh once.")
