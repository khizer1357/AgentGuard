from psycopg.types.json import Jsonb
import os
from pathlib import Path

import psycopg
from psycopg.rows import dict_row
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")


def get_connection():
    return psycopg.connect(
        host=os.getenv("POSTGRES_HOST", "127.0.0.1"),
        port=os.getenv("POSTGRES_PORT", "5432"),
        dbname=os.getenv("POSTGRES_DB", "agentguard"),
        user=os.getenv("POSTGRES_USER", "agentguard"),
        password=os.environ["POSTGRES_PASSWORD"],
        row_factory=dict_row,
        connect_timeout=5
    )


def check_database():
    with get_connection() as connection:
        return connection.execute(
            """
            SELECT
                current_database() AS database,
                current_user AS username
            """
        ).fetchone()

def save_test_run(test_type, result, test_case_id=None):

    details = {
        key: result[key]
        for key in [
            "expected_status",
            "max_latency",
            "status_passed",
            "latency_passed",
            "json_passed"
        ]
        if key in result
    }

    with get_connection() as connection:
        row = connection.execute(
            """
            INSERT INTO test_runs (
                test_case_id,
                test_type,
                target_url,
                passed,
                actual_status,
                latency_seconds,
                error,
                screenshot,
                details
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
            RETURNING id;
            """,
            (
                test_case_id,
                test_type,
                result["url"],
                result["passed"],
                result.get("actual_status"),
                result.get("latency"),
                result.get("error"),
                result.get("screenshot"),
                Jsonb(details)
            )
        ).fetchone()

        run_id = row["id"]

        for number, step in enumerate(result.get("steps", []), start=1):
            connection.execute(
                """
                INSERT INTO test_steps (
                    run_id, step_number, action, passed, error
                )
                VALUES (%s, %s, %s, %s, %s);
                """,
                (
                    run_id,
                    number,
                    step["action"],
                    step["passed"],
                    step.get("error")
                )
            )

        return run_id

def get_test_runs(limit=20, offset=0):
    with get_connection() as connection:
        return connection.execute(
            """
            SELECT
                id,
                test_type,
                target_url,
                passed,
                actual_status,
                latency_seconds,
                executed_at
            FROM test_runs
            ORDER BY executed_at DESC, id DESC
            LIMIT %s OFFSET %s;
            """,
            (limit, offset)
        ).fetchall()
    
def get_test_run(run_id):
    with get_connection() as connection:
        run = connection.execute(
            """
            SELECT *
            FROM test_runs
            WHERE id = %s;
            """,
            (run_id,)
        ).fetchone()

        if run is None:
            return None

        steps = connection.execute(
            """
            SELECT step_number, action, passed, error
            FROM test_steps
            WHERE run_id = %s
            ORDER BY step_number;
            """,
            (run_id,)
        ).fetchall()

        return {**run, "steps": steps}
    
def get_test_summary():
    with get_connection() as connection:
        return connection.execute(
            """
            SELECT
                test_type,
                COUNT(*) AS total_tests,
                COUNT(*) FILTER (
                    WHERE passed = TRUE
                ) AS passed_tests,
                COUNT(*) FILTER (
                    WHERE passed = FALSE
                ) AS failed_tests,
                ROUND(
                    100.0 * AVG(passed::INTEGER), 2
                ) AS pass_rate,
                ROUND(
                    AVG(latency_seconds)::NUMERIC, 3
                ) AS avg_latency,
                ROUND(
                    (
                        PERCENTILE_CONT(0.95)
                        WITHIN GROUP (
                            ORDER BY latency_seconds
                        )
                    )::NUMERIC, 3
                ) AS p95_latency
            FROM test_runs
            GROUP BY test_type
            ORDER BY test_type;
            """
        ).fetchall()
    
def create_test_suite(name, description=None):
    with get_connection() as connection:
        return connection.execute(
            """
            INSERT INTO test_suites (name, description)
            VALUES (%s, %s)
            RETURNING id, name, description, created_at;
            """,
            (name, description)
        ).fetchone()


def get_test_suites():
    with get_connection() as connection:
        return connection.execute(
            """
            SELECT
                s.id,
                s.name,
                s.description,
                s.created_at,
                COUNT(c.id) AS total_cases
            FROM test_suites AS s
            LEFT JOIN test_cases AS c
                ON s.id = c.suite_id
            GROUP BY s.id
            ORDER BY s.created_at DESC, s.id DESC;
            """
        ).fetchall()
    
def create_test_case(suite_id, name, test_type, configuration):
    with get_connection() as connection:
        return connection.execute(
            """
            INSERT INTO test_cases (
                suite_id,
                name,
                test_type,
                configuration
            )
            VALUES (%s, %s, %s, %s)
            RETURNING *;
            """,
            (
                suite_id,
                name,
                test_type,
                Jsonb(configuration)
            )
        ).fetchone()


def get_test_cases(suite_id):
    with get_connection() as connection:

        suite = connection.execute(
            """
            SELECT id
            FROM test_suites
            WHERE id = %s;
            """,
            (suite_id,)
        ).fetchone()

        if suite is None:
            return None

        return connection.execute(
            """
            SELECT *
            FROM test_cases
            WHERE suite_id = %s
            ORDER BY id;
            """,
            (suite_id,)
        ).fetchall()


def get_test_case(case_id):
    with get_connection() as connection:
        return connection.execute(
            """
            SELECT *
            FROM test_cases
            WHERE id = %s;
            """,
            (case_id,)
        ).fetchone()
    
def get_regression_history(limit=50):
    with get_connection() as connection:
        return connection.execute(
            """
            WITH run_history AS (
                SELECT
                    id,
                    test_case_id,
                    passed,
                    latency_seconds,
                    executed_at,

                    LAG(id) OVER case_history
                        AS previous_run_id,

                    LAG(passed) OVER case_history
                        AS previous_passed,

                    LAG(latency_seconds) OVER case_history
                        AS previous_latency

                FROM test_runs
                WHERE test_case_id IS NOT NULL

                WINDOW case_history AS (
                    PARTITION BY test_case_id
                    ORDER BY executed_at, id
                )
            )

            SELECT
                h.id AS run_id,
                h.test_case_id,
                c.name AS test_name,
                h.previous_run_id,
                h.passed,
                h.previous_passed,
                h.latency_seconds,
                h.previous_latency,

                ROUND(
                    (
                        100.0 *
                        (h.latency_seconds - h.previous_latency)
                        / NULLIF(h.previous_latency, 0)
                    )::NUMERIC, 2
                ) AS latency_change_percent,

                COALESCE(
                    h.previous_passed = TRUE
                    AND h.passed = FALSE,
                    FALSE
                ) AS status_regression,

                COALESCE(
                    h.previous_latency > 0
                    AND h.latency_seconds >= h.previous_latency * 1.5
                    AND h.latency_seconds - h.previous_latency >= 0.1,
                    FALSE
                ) AS latency_regression,

                h.executed_at

            FROM run_history AS h

            INNER JOIN test_cases AS c
                ON h.test_case_id = c.id

            ORDER BY h.executed_at DESC, h.id DESC

            LIMIT %s;
            """,
            (limit,)
        ).fetchall()