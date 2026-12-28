BEGIN;

CREATE INDEX IF NOT EXISTS idx_test_runs_executed_at
ON test_runs (executed_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_test_runs_case_history
ON test_runs (test_case_id, executed_at, id)
WHERE test_case_id IS NOT NULL;

COMMIT;