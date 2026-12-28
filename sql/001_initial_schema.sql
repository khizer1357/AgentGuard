BEGIN;

CREATE TABLE test_suites (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE test_cases (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    suite_id BIGINT NOT NULL REFERENCES test_suites(id),
    name TEXT NOT NULL,
    test_type TEXT NOT NULL CHECK (test_type IN ('api', 'browser', 'llm')),
    configuration JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (suite_id, name)
);

CREATE TABLE test_runs (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    test_case_id BIGINT REFERENCES test_cases(id) ON DELETE SET NULL,
    test_type TEXT NOT NULL CHECK (test_type IN ('api', 'browser', 'llm')),
    target_url TEXT NOT NULL,
    passed BOOLEAN NOT NULL,
    actual_status INTEGER,
    latency_seconds DOUBLE PRECISION CHECK (latency_seconds >= 0),
    error TEXT,
    screenshot TEXT,
    details JSONB NOT NULL DEFAULT '{}'::JSONB,
    executed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE test_steps (
    run_id BIGINT NOT NULL REFERENCES test_runs(id) ON DELETE CASCADE,
    step_number INTEGER NOT NULL CHECK (step_number > 0),
    action TEXT NOT NULL,
    passed BOOLEAN NOT NULL,
    error TEXT,
    PRIMARY KEY (run_id, step_number)
);

COMMIT;