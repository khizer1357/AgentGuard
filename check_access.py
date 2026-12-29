"""Verify the combined localhost gateway without reading or printing credentials."""
import time
import httpx


def check():
    with httpx.Client(base_url="http://localhost:8080", follow_redirects=False,
                      trust_env=False, timeout=5) as client:
        for _ in range(45):
            try:
                health = client.get("/api/health")
                private = client.get("/owner/session")
                if health.status_code == 200 and private.status_code == 401:
                    break
            except httpx.HTTPError:
                pass
            time.sleep(1)
        else:
            raise SystemExit("Gateway not ready or missing access checks. Do not publish it.")
        if health.json().get("mode") != "public-demo":
            raise SystemExit("Expected the isolated demo API.")
        for path in ("/api/runs", "/api/suites"):
            response = client.get(path)
            if response.status_code != 200 or response.json() != []:
                raise SystemExit("Unexpected shared data at " + path)
        print("Guest requests go to the restricted demo.")
        for path in ("/owner/", "/owner/index.html"):
            response = client.get(path)
            if response.status_code != 302 or not response.headers.get("location", "").endswith("/signin.html"):
                raise SystemExit("Private page guard failed for " + path)
        for path in ("/owner/api/runs", "/owner/api/suites", "/owner/api/analytics/summary"):
            if client.get(path).status_code != 401:
                raise SystemExit("Private API guard failed for " + path)
        response = client.post("/owner/api/tests/browser", headers={"Origin": "http://localhost:8080"}, json={})
        if response.status_code != 401:
            raise SystemExit("Private action guard failed.")
        if client.post("/owner/login", headers={"Origin": "https://other.example"}, json={}).status_code != 403:
            raise SystemExit("Origin check failed.")
        if client.get("/signin.html").status_code != 200:
            raise SystemExit("Sign-in page missing.")
        print("Private pages and API blocked for guests. Cross-site login blocked.")
        print("Open http://localhost:8080/ and choose Sign In or Try Demo.")


if __name__ == "__main__":
    check()
