import json
import os
import unittest
from unittest.mock import patch

import httpx

from agentguard.ai_generator import GenerationError, generate_browser_test


def ok():
    text = json.dumps({"name": "Text", "description": "Check text",
                       "steps": [{"action": "check_text", "value": "Hello"}]})
    return httpx.Response(200, json={"candidates": [
        {"finishReason": "STOP", "content": {"parts": [{"text": text}]}}
    ]})


@patch.dict(os.environ, GEMINI_API_KEY="dummy", GEMINI_MODEL="gemini-3.5-flash-lite",
            GEMINI_FALLBACK_MODEL="gemini-3.1-flash-lite")
@patch("agentguard.ai_generator.time.sleep")
@patch("agentguard.ai_generator.httpx.post")
class TestRetries(unittest.TestCase):
    def test_retry_primary(self, post, sleep):
        post.side_effect = [httpx.Response(503), ok()]
        self.assertEqual(generate_browser_test("Check Hello", {})["name"], "Text")
        sleep.assert_called_once_with(1)
        self.assertEqual(post.call_args_list[0].args, post.call_args_list[1].args)

    def test_fallback(self, post, sleep):
        post.side_effect = [httpx.Response(503), httpx.Response(503), ok()]
        self.assertEqual(generate_browser_test("Check Hello", {})["name"], "Text")
        self.assertEqual([c.args[0] for c in sleep.call_args_list], [1, 2])
        self.assertIn("/gemini-3.1-flash-lite:", post.call_args.args[0])
        self.assertFalse(post.call_args.kwargs["follow_redirects"])

    def test_exhausted(self, post, sleep):
        post.return_value = httpx.Response(503)
        with self.assertRaises(GenerationError) as caught:
            generate_browser_test("Check Hello", {})
        self.assertEqual(caught.exception.status_code, 503)
        self.assertEqual(post.call_count, 3)

    def test_non_retryable(self, post, sleep):
        for status in (400, 401, 403, 404, 429, 302):
            post.reset_mock()
            post.return_value = httpx.Response(status)
            with self.assertRaises(GenerationError):
                generate_browser_test("Check Hello", {})
            post.assert_called_once()
        sleep.assert_not_called()

    def test_retry_after(self, post, sleep):
        post.side_effect = [httpx.Response(503, headers={"Retry-After": "4"}), ok()]
        generate_browser_test("Check Hello", {})
        sleep.assert_called_once_with(4)

    def test_long_wait_stops(self, post, sleep):
        post.return_value = httpx.Response(503, headers={"Retry-After": "120"})
        with self.assertRaises(GenerationError):
            generate_browser_test("Check Hello", {})
        sleep.assert_not_called()
        post.assert_called_once()

    def test_disabled_fallback(self, post, sleep):
        os.environ["GEMINI_FALLBACK_MODEL"] = ""
        post.return_value = httpx.Response(503)
        with self.assertRaises(GenerationError):
            generate_browser_test("Check Hello", {})
        self.assertEqual(post.call_count, 2)
