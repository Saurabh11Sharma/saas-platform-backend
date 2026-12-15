#!/usr/bin/env bash
set -euo pipefail

for attempt in $(seq 1 30); do
  if docker info >/dev/null 2>&1; then
    docker compose version
    exit 0
  fi
  sleep 2
done

echo "Docker Engine did not become ready. Check the Codespace Docker-in-Docker feature logs." >&2
exit 1
