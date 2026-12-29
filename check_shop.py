"""Run one practice-store workflow on the combined localhost demo. No AI requests."""
import httpx
from agentguard import shop


def main():
    steps = [
        dict(action="fill", selector=shop.SEARCH, value="Blue Top"),
        dict(action="click", selector=shop.SUBMIT),
        dict(action="check_text", value="Blue Top"),
        dict(action="click", selector=shop.ADD),
        dict(action="click", selector=shop.VIEW),
        dict(action="check_text", value="Blue Top"),
        dict(action="click", selector=shop.REMOVE),
        dict(action="check_text", value="Cart is empty!"),
    ]
    with httpx.Client(base_url="http://localhost:8080/api/", trust_env=False, timeout=150) as client:
        if client.get("health").json().get("mode") != "public-demo":
            raise SystemExit("Expected the combined public demo on port 8080.")
        res = client.post("tests/browser", json={"url":shop.URL,"steps":steps})
        if res.status_code != 200:
            raise SystemExit(f"Shop HTTP {res.status_code}. {res.text[:200]}")
        data = res.json()
        for i, step in enumerate(data.get("steps", []), 1):
            print(i, step["action"], "passed" if step["passed"] else "failed")
        if not data.get("passed") or len(data.get("steps",[])) != len(steps):
            raise SystemExit(data.get("error") or "Shopping test incomplete.")
        print("Live shopping check passed. No Gemini calls used.")


if __name__ == "__main__":
    main()
