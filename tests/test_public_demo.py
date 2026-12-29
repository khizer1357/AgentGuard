import os
import tempfile
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from agentguard import public_demo as demo


class PublicDemoTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        env = patch.dict(os.environ, DEMO_LIMIT_DB=folder.name + "/limits.db", GEMINI_API_KEY="")
        env.start()
        self.addCleanup(env.stop)
        self.client = TestClient(demo.app)
        self.addCleanup(self.client.close)
        self.steps = [
            dict(action="fill", selector="input.new-todo", value="Buy groceries"),
            dict(action="press", selector="input.new-todo", value="Enter"),
            dict(action="check_text", value="Buy groceries")
        ]
        self.browser = dict(url=demo.TODO, steps=self.steps)
        self.goal = dict(url=demo.TODO, requirement="Create a task")

    def test_separate_app(self):
        self.assertEqual(self.client.get("/health").json()["mode"], "public-demo")
        for path in ["/runs", "/suites", "/analytics/summary", "/analytics/regressions"]:
            self.assertEqual(self.client.get(path).json(), [])
        for path in ["/runs/1", "/suites/1/cases", "/docs", "/openapi.json"]:
            self.assertEqual(self.client.get(path).status_code, 404)
        for path in ["/cases/1/run", "/suites", "/suites/1/run", "/suites/1/cases"]:
            self.assertIn(self.client.post(path).status_code, (404, 405))

    @patch.object(demo, "run_api_test")
    def test_api_policy(self, run):
        for config in [dict(url="https://example.com/"), dict(method="POST"), dict(payload={})]:
            body = {"url": demo.API, "expected_status": 200, **config}
            self.assertEqual(self.client.post("/tests/api", json=body).status_code, 422)
        run.assert_not_called()
        run.return_value = {"passed": True, "debug": "hidden"}
        reply = self.client.post("/tests/api", json={"url": demo.API, "expected_status": 200})
        self.assertTrue(reply.json()["passed"])
        self.assertNotIn("hidden", reply.text)

    @patch.object(demo, "run_browser_test")
    def test_selector_policy(self, run):
        self.steps[0]["selector"] = "#other"
        reply = self.client.post("/tests/browser", json=self.browser)
        self.assertEqual(reply.status_code, 422)
        self.assertNotIn("#other", reply.text)
        run.assert_not_called()

    @patch.object(demo, "run_browser_test")
    def test_browser_limit_and_redaction(self, run):
        run.return_value = {"passed": False, "steps": [], "screenshot": "private.png", "error": "secret"}
        with patch.object(demo.time, "time", return_value=10000):
            for status in [200, 200, 429]:
                reply = self.client.post("/tests/browser", json=self.browser)
                self.assertEqual(reply.status_code, status)
                self.assertNotIn("private.png", reply.text)
                self.assertNotIn("secret", reply.text)
        self.assertEqual(run.call_count, 2)

    def test_slot(self):
        with demo.exclusive():
            self.assertEqual(self.client.post("/tests/browser", json=self.browser).status_code, 429)

    def test_ai_off(self):
        self.assertEqual(self.client.post("/tests/browser/generate", json=self.goal).status_code, 503)

    @patch.object(demo, "generate_browser_test")
    def test_draft_budget(self, generate):
        generate.return_value = {"steps": self.steps}
        def post(ip):
            return self.client.post("/tests/browser/generate", json=self.goal,
                                    headers={"X-Demo-Client": str(ip)}).status_code
        with patch.dict(os.environ, GEMINI_API_KEY="dummy"), patch.object(demo.time, "time", return_value=10000):
            for i in range(5):
                self.assertEqual([post(i), post(i), post(i)], [200, 200, 429])
            self.assertEqual(post(6), 429)
        self.assertEqual(generate.call_count, 10)

    @patch.object(demo, "run_api_test")
    def test_demo_policy_feedback(self, run):
        for config, hint in [({"method": "POST", "payload": {"x": 1}}, "GET"),
                             ({"method": "POST"}, "GET"), ({"payload": {}}, "body")]:
            body = {"url": demo.API, "expected_status": 200, **config}
            reply = self.client.post("/tests/api", json=body)
            self.assertEqual(reply.status_code, 422)
            self.assertIn(hint, reply.json()["detail"])
        run.assert_not_called()

    @patch.object(demo, "run_browser_test")
    def test_wrong_url_feedback(self, run):
        self.browser["url"] = "https://example.com/"
        reply = self.client.post("/tests/browser", json=self.browser)
        self.assertEqual(reply.status_code, 422)
        self.assertIn(demo.TODO, reply.json()["detail"])
        self.assertNotIn("example.com", reply.text)
        run.assert_not_called()

    def test_draft_indicator(self):
        self.assertFalse(self.client.get("/health").json()["drafts_enabled"])
        with patch.dict(os.environ, GEMINI_API_KEY="dummy"):
            response = self.client.get("/health")
            self.assertTrue(response.json()["drafts_enabled"])
            self.assertNotIn("dummy", response.text)
