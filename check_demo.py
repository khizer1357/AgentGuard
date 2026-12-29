"""Smoke test the localhost preview. Never contact the regular local backend."""
import httpx

base = "http://127.0.0.1:8081/api"
health = httpx.get(base + "/health", timeout=10, trust_env=False, follow_redirects=False)
if health.status_code != 200 or health.json().get("mode") != "public-demo":
    raise SystemExit("Expected the isolated demo. Stopping.")
print("Verified demo mode.")
for path in ("/runs", "/suites"):
    response = httpx.get(base + path, timeout=10, trust_env=False, follow_redirects=False)
    if response.status_code != 200 or response.json() != []:
        raise SystemExit("Unexpected demo data. Stopping.")
print("No shared runs or suites.")
for name, changes, hint in [
    ("POST with body", {"method": "POST", "payload": {"title": "Security Test"}}, "GET"),
    ("POST without body", {"method": "POST"}, "GET"),
    ("GET with body", {"payload": {"title": "Security Test"}}, "body"),
]:
    response = httpx.post(base + "/tests/api", json={
        "url": "https://jsonplaceholder.typicode.com/posts/1",
        "method": "GET", "expected_status": 200, "max_latency": 2,
        "expected_json": None, "payload": None, **changes
    }, timeout=15, trust_env=False, follow_redirects=False)
    if response.status_code != 422 or hint not in response.json().get("detail", ""):
        raise SystemExit(f"{name}: unexpected response ({response.status_code}). Check preview version.")
    print(f"{name} blocked (422).")

result = httpx.post(base + "/tests/api", json={
    "method": "GET", "url": "https://jsonplaceholder.typicode.com/posts/1",
    "expected_status": 200, "max_latency": 10, "expected_json": {"id": 1}
}, timeout=25, trust_env=False, follow_redirects=False)
print("Demo API HTTP status", result.status_code)
if result.status_code != 200 or result.json().get("passed") is not True:
    raise SystemExit("Sample API check failed. Check the preview backend and network.")
print("Sample API check passed.")
