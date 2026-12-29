import secrets
import unittest
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

from agentguard.owner_access import create_gate, password_digest

ORIGIN = "http://localhost:8080"
PASS = "example-for-isolated-tests"
SALT = bytes(range(16))
CREDENTIAL = SALT.hex() + ":" + password_digest(PASS, SALT).hex()


class OwnerTests(unittest.TestCase):
    def setUp(self):
        private = FastAPI()

        @private.get("/runs")
        def runs():
            return ["private"]

        @private.post("/tests/browser")
        def run():
            return {"passed": True}

        self.client = TestClient(create_gate(private, ORIGIN, CREDENTIAL), base_url=ORIGIN)
        self.addCleanup(self.client.close)

    def login(self, password=PASS):
        return self.client.post("/owner/login", json={"password": password},
                                headers={"Origin": ORIGIN})

    def test_no_guest_access(self):
        for path in ["/owner/api/runs", "/owner/session", "/owner/api/docs", "/owner/api/suites",
                     "/owner/api/analytics/summary", "/runs"]:
            self.assertEqual(self.client.get(path).status_code, 401)

    def test_login_and_logout(self):
        self.assertEqual(self.login("wrong").status_code, 401)
        reply = self.login()
        self.assertEqual(reply.status_code, 204)
        self.assertIn("HttpOnly", reply.headers["set-cookie"])
        self.assertIn("SameSite=strict", reply.headers["set-cookie"])
        token = self.client.cookies.get("ag_owner_local")
        self.assertEqual(self.client.get("/owner/api/runs").json(), ["private"])
        self.assertEqual(self.client.post("/owner/logout", headers={"Origin": ORIGIN}).status_code, 204)
        self.client.cookies.set("ag_owner_local", token)
        self.assertEqual(self.client.get("/owner/session").status_code, 401)

    def test_secure_cookie_and_origin(self):
        with self.assertRaises(ValueError):
            create_gate(FastAPI(), "http://site.example", CREDENTIAL)
        origin = "https://site.example"
        with TestClient(create_gate(FastAPI(), origin, CREDENTIAL), base_url=origin) as c:
            reply = c.post("/owner/login", json={"password": PASS}, headers={"Origin": origin})
            self.assertIn("; Secure", reply.headers["set-cookie"])
            self.assertEqual(c.get("/owner/session").status_code, 204)

    def test_request_origin(self):
        self.assertEqual(self.client.post("/owner/login", json={}).status_code, 403)
        self.login()
        self.assertEqual(self.client.post("/owner/api/tests/browser",
                         headers={"Origin": "https://other.example"}).status_code, 403)
        self.assertEqual(self.client.post("/owner/api/tests/browser",
                         headers={"Origin": ORIGIN}).status_code, 200)

    def test_limit(self):
        for _ in range(5):
            self.assertEqual(self.client.post("/owner/login", json={}, headers={"Origin": ORIGIN}).status_code, 400)
        self.assertEqual(self.login().status_code, 429)

    def test_session_expiry(self):
        self.login()
        import time
        later = time.monotonic() + 3601
        with patch("agentguard.owner_access.time.monotonic", return_value=later):
            self.assertEqual(self.client.get("/owner/session").status_code, 401)

    def test_rotation(self):
        self.login()
        old = self.client.cookies.get("ag_owner_local")
        self.login()
        self.client.cookies.clear()
        self.client.cookies.set("ag_owner_local", old)
        self.assertEqual(self.client.get("/owner/session").status_code, 401)

    def test_invalid_session(self):
        self.client.cookies.set("ag_owner_local", secrets.token_hex(32))
        self.assertEqual(self.client.get("/owner/api/runs").status_code, 401)
