import json
import os
import unittest
from unittest.mock import patch

import httpx

from agentguard.ai_generator import GenerationError, generate_browser_test

CONTROLS = {"todo_input": "input.new-todo"}
GOAL = "Add Buy groceries and check that it appears."
STEPS = [
    {"action": "fill", "target": "todo_input", "value": "Buy groceries"},
    {"action": "press", "target": "todo_input", "value": "Enter"},
    {"action": "check_text", "value": "Buy groceries"}
]


def reply(steps, finish="STOP"):
    draft = {"name": "Add todo", "description": GOAL, "steps": steps}
    return httpx.Response(200, json={"candidates": [{
        "finishReason": finish, "content": {"parts": [{"text": json.dumps(draft)}]}
    }]})


@patch.dict(os.environ, GEMINI_API_KEY="fake", GEMINI_MODEL="gemini-3.5-flash-lite")
@patch("agentguard.ai_generator.httpx.post")
class TestGenerator(unittest.TestCase):
    def test_draft(self, post):
        post.return_value = reply(STEPS)
        result = generate_browser_test(GOAL, CONTROLS)
        self.assertEqual(result["steps"], [
            {"action": "fill", "selector": "input.new-todo", "value": "Buy groceries"},
            {"action": "press", "selector": "input.new-todo", "value": "Enter"},
            STEPS[-1]
        ])
        post.assert_called_once()
        self.assertFalse(post.call_args.kwargs["follow_redirects"])
        self.assertNotIn("input.new-todo", str(post.call_args.kwargs["json"]))

    def test_reject_invalid_drafts(self, post):
        for steps in [
            [], STEPS[:1], [STEPS[-1]] * 21,
            [{"action": "click", "target": "unknown"}, STEPS[-1]],
            [{"action": "click", "selector": "#other"}, STEPS[-1]],
            [{"action": "press", "target": "todo_input", "value": "Unsupported"}, STEPS[-1]],
            [{"action": "other"}, STEPS[-1]], [{"action": "check_text"}]
        ]:
            with self.subTest(steps=steps):
                post.return_value = reply(steps)
                with self.assertRaises(GenerationError):
                    generate_browser_test(GOAL, CONTROLS)

    def test_no_key(self, post):
        with patch.dict(os.environ, GEMINI_API_KEY=""):
            with self.assertRaises(GenerationError):
                generate_browser_test(GOAL, CONTROLS)
        post.assert_not_called()

    def test_incomplete_or_unreadable(self, post):
        for response in [reply(STEPS, "MAX_TOKENS"), httpx.Response(200, text="bad"),
                         httpx.Response(200, json={})]:
            post.return_value = response
            with self.assertRaises(GenerationError):
                generate_browser_test(GOAL, CONTROLS)

    def test_quota(self, post):
        post.return_value = httpx.Response(429, text="private details")
        with self.assertRaises(GenerationError) as caught:
            generate_browser_test(GOAL, CONTROLS)
        self.assertEqual(caught.exception.status_code, 429)
        self.assertNotIn("private details", str(caught.exception))

    def test_timeout(self, post):
        post.side_effect = httpx.ReadTimeout("private details")
        with self.assertRaises(GenerationError) as caught:
            generate_browser_test(GOAL, CONTROLS)
        self.assertEqual(caught.exception.status_code, 504)
