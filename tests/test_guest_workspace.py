import os
from unittest.mock import patch
import httpx
import unittest
import tempfile
from fastapi.testclient import TestClient
from agentguard import guest_workspace as guest


class WorkspaceTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        env = patch.dict(os.environ, DEMO_LIMIT_DB=folder.name+"/limits.db",
                         GEMINI_API_KEY="dummy", GEMINI_MODEL="gemini-primary",
                         GEMINI_FALLBACK_MODEL="gemini-fallback")
        env.start()
        self.addCleanup(env.stop)
        self.client = TestClient(guest.app)
        self.addCleanup(self.client.close)

    def test_guest_routes(self):
        client = self.client
        assert client.get("/health").json()["drafts_enabled"]
        for path in ("/suites", "/runs", "/analytics/summary"):
            assert client.get(path).json() == []
        for path in ("/owner/api/runs", "/runs/1", "/suites/1/cases"):
            assert client.get(path).status_code == 404
        with patch.object(guest.demo, "evaluate_llm_response", return_value={"passed": True}):
            assert client.post("/tests/llm", json={"response_text":'{"x":1}',
                                "required_fields":{"x":"integer"}}).json()["passed"]


    def test_api(self):
        client = self.client
        with patch.object(guest.demo, "run_api_test", return_value={"passed":True}) as run:
            base = "https://jsonplaceholder.typicode.com/"
            for method, path, code in [("GET","users/1",200), ("POST","posts",200),
                                       ("PUT","posts/2",200), ("GET","posts/1?x",422),
                                       ("DELETE","users/1",422), ("GET","../",422)]:
                r = client.post("/tests/api", json=dict(url=base+path, method=method, expected_status=200))
                assert r.status_code == code
            assert run.call_count == 3


    def test_browser(self):
        client = self.client
        with patch.object(guest.demo,"run_browser_test",return_value={"passed":True,"steps":[]}) as run:
            steps = [dict(action="click",selector=".toggle"),dict(action="check_text",value="Done")]
            for url in ("http://localhost",guest.FORM):
                assert client.post("/tests/browser", json=dict(url=url,steps=steps)).status_code == 422
            for code in (200,200,429):
                assert client.post("/tests/browser", json=dict(url=guest.demo.TODO,steps=steps)).status_code == code
            assert run.call_count == 2


    def test_retry_budget(self):
        client = self.client
        page = {"passed":True,"controls":{"todo_input":"input.new-todo"}}
        with patch.object(guest.demo, "run_browser_test", return_value=page), \
             patch("agentguard.ai_generator.httpx.post",return_value=httpx.Response(503)) as post, \
             patch("agentguard.ai_generator.time.sleep"), patch("time.time",return_value=12000):
            for ip in ("a","a","b","c","d","e"):
                r = client.post("/tests/browser/generate",headers={"X-Demo-Client":ip},
                                json=dict(url=guest.demo.TODO,requirement="Make a task"))
                assert r.status_code in (503,429)
            assert post.call_count == 10
            assert r.status_code == 429


    def test_prompt_limit(self):
        client = self.client
        page = {"passed":True,"controls":{"todo_input":"input.new-todo"}}
        with patch.object(guest.demo,"run_browser_test",return_value=page), \
             patch.object(guest,"generate_browser_test",return_value={"steps":[{"action":"check_text","value":"done"}]}) as generate:
            for code in (200,200,429):
                assert client.post("/tests/browser/generate",json=dict(url=guest.demo.TODO,requirement="Check")).status_code == code
            assert generate.call_count == 2
