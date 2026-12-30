"""Private owner service and atomic demo budgets. Never expose port 8000."""
import hashlib
import os
from pathlib import Path
import secrets
import time

from fastapi import FastAPI, Response
from agentguard.database import get_connection
from agentguard.owner_access import build as owner_gate

LIMITS = {
    "api": (60, 6, 30), "evaluation": (60, 10, 60),
    "browser": (60, 2, 6), "browser_day": (86400, 12, 100),
    "draft": (86400, 2, 10), "guest_calls": (86400, 3, 10),
}


def initialize(db):
    db.execute("SELECT pg_advisory_xact_lock(7319042)")
    tables = ("test_suites", "test_cases", "test_runs", "test_steps")
    found = [db.execute("SELECT to_regclass(%s) AS t", (t,)).fetchone()["t"]
             for t in tables]
    if any(found) and not all(found):
        raise RuntimeError("Incomplete AgentGuard schema. Review before retrying.")
    files = ["002_indexes.sql"]
    if not any(found):
        files.insert(0, "001_initial_schema.sql")
    for file in files:
        body = (Path("sql") / file).read_text().strip()
        if not (body.startswith("BEGIN;") and body.endswith("COMMIT;")):
            raise RuntimeError("Unexpected SQL transaction wrapper")
        db.execute(body[6:-7])
    db.execute("""CREATE TABLE IF NOT EXISTS guest_budget (
        kind text, bucket bigint, who text, n integer NOT NULL,
        PRIMARY KEY(kind,bucket,who))""")
    db.execute("CREATE TABLE IF NOT EXISTS guest_salt (id integer PRIMARY KEY, salt bytea)")
    db.execute("INSERT INTO guest_salt VALUES (1,%s) ON CONFLICT DO NOTHING",
               (secrets.token_bytes(32),))
    return db.execute("SELECT salt FROM guest_salt WHERE id=1").fetchone()["salt"]


class LimitReached(Exception):
    pass


def build():
    gate = owner_gate()
    os.environ["PGSSLMODE"] = "require"
    with get_connection() as db:
        salt = initialize(db)
    print("AgentGuard schema ready", flush=True)
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, redirect_slashes=False)

    @app.post("/internal/debit/{kind}")
    def debit(kind: str, client: str):
        if kind not in LIMITS or len(client) != 64:
            return Response(status_code=400)
        seconds, individual, total = LIMITS[kind]
        bucket = int(time.time()) // seconds
        key = hashlib.blake2s(client.encode(), key=salt).hexdigest()
        try:
            with get_connection() as db:
                db.execute("DELETE FROM guest_budget WHERE kind=%s AND bucket<%s",
                           (kind, bucket))
                for who, cap in (("global", total), (key, individual)):
                    row = db.execute("""INSERT INTO guest_budget VALUES (%s,%s,%s,1)
                        ON CONFLICT(kind,bucket,who) DO UPDATE SET n=guest_budget.n+1
                        WHERE guest_budget.n < %s RETURNING n""",
                        (kind, bucket, who, cap)).fetchone()
                    if not row:
                        raise LimitReached
        except LimitReached:
            return Response(status_code=429)
        return Response(status_code=204)

    app.mount("/", gate)
    return app
