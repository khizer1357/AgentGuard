#!/bin/sh
set -eu
cd "$(dirname "$0")"
python -m pytest tests/test_public_demo.py -q
docker compose -p agentguard-preview -f compose.demo.yaml up -d --build
for attempt in $(seq 1 30); do
  if curl -fsS --max-time 2 http://127.0.0.1:8081/api/health >/dev/null 2>&1; then
    python check_demo.py
    exit 0
  fi
  sleep 1
done
echo "Preview did not respond. Check Docker Compose logs."
exit 1
