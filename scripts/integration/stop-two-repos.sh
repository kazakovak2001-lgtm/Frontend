#!/usr/bin/env bash
set -euo pipefail

docker rm --force \
  roblox-ai-studio-frontend-integration-1a \
  roblox-ai-studio-backend-integration-1a \
  >/dev/null 2>&1 || true

if [[ -f /tmp/integration-1a-ollama-double.pid ]]; then
  kill "$(cat /tmp/integration-1a-ollama-double.pid)" >/dev/null 2>&1 || true
fi

rm -f \
  /tmp/integration-1a-ollama-double.pid \
  /tmp/integration-1a-backend-health.json \
  /tmp/integration-1a-frontend-health.json

printf 'INTEGRATION-1A containers stopped.\n'
