# Test History Query Optimization

## Objective

Evaluate a composite PostgreSQL index for retrieving
the 20 most recent test runs.

## Environment

- PostgreSQL 16
- Docker Desktop
- Local Mac development environment
- 50,000 synthetic test records
- Isolated testing database

## Results

| Metric | Index scans disabled | Index scan |
|---|---:|---:|
| Execution time | 25.659 ms | 0.046 ms |
| Shared buffer hits | 667 | 3 |
| Rows scanned | 50000 | 20 |

Observed execution-time improvement: approximately 558x.

## Explanation

The indexed query retrieved the latest records
directly, avoiding a sequential scan and sort.

## Limitations

This was a single controlled local experiment using
synthetic data. Results depend on caching, hardware,
data distribution and query planner decisions.
The result does not represent production performance.

All temporary records were rolled back after testing.