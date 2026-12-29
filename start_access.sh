#!/bin/sh
set -eu
cd "$(dirname "$0")"
if ! grep -q '^OWNER_CREDENTIAL=.' .env; then
  python setup_owner.py
fi
python -m pytest -q tests/test_owner_access.py tests/test_public_demo.py
access_compose() {
  docker compose -f compose.yaml -f compose.access.yaml "$@"
}
access_compose config --quiet
access_compose up -d --wait db
access_compose up -d --build --force-recreate --no-deps demo backend frontend || exit 1
python check_access.py
