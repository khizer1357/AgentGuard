import pytest
from contextlib import contextmanager
from uuid import uuid4
from agentguard import database


@pytest.fixture
def test_database(monkeypatch):
    monkeypatch.setenv("POSTGRES_DB", "agentguard_test")

    with database.get_connection() as connection:

        current = connection.execute(
            "SELECT current_database() AS name"
        ).fetchone()

        assert current["name"] == "agentguard_test"

        @contextmanager
        def use_test_connection():
            yield connection

        monkeypatch.setattr(
            database,
            "get_connection",
            use_test_connection
        )

        try:
            yield connection
        finally:
            connection.rollback()


def test_regression_detection(test_database):

    suite = database.create_test_suite(
        f"Integration Suite {uuid4()}"
    )

    url = "https://jsonplaceholder.typicode.com/posts/1"

    case = database.create_test_case(
        suite["id"],
        "API Performance Test",
        "api",
        {
            "url": url,
            "expected_status": 200
        }
    )

    def save_run(latency, passed):
        return database.save_test_run(
            "api",
            {
                "url": url,
                "passed": passed,
                "latency": latency
            },
            test_case_id=case["id"]
        )

    baseline = save_run(0.2, True)
    normal = save_run(0.25, True)
    slow = save_run(0.6, True)
    failed = save_run(0.6, False)

    results = database.get_regression_history()

    history = {
        row["run_id"]: row
        for row in results
    }

    assert history[baseline]["previous_run_id"] is None

    assert history[normal]["latency_regression"] is False

    assert history[slow]["latency_regression"] is True

    assert history[failed]["status_regression"] is True

def test_llm_evaluation_persistence(test_database):

    from agentguard.llm_runner import evaluate_llm_response

    result = evaluate_llm_response(
        '{"priority": 123}',
        {"priority": "string"}
    )

    result["url"] = "evaluation://submitted-response"

    run_id = database.save_test_run("llm", result)

    stored = database.get_test_run(run_id)

    assert stored["test_type"] == "llm"
    assert stored["passed"] is False

    assert len(stored["steps"]) == 2

    assert stored["steps"][0]["passed"] is True
    assert stored["steps"][1]["passed"] is False

    assert stored["steps"][1]["error"] is not None