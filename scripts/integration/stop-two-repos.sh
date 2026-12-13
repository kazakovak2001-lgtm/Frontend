#!/usr/bin/env bash
set -euo pipefail

docker rm --force \
  roblox-ai-studio-frontend-integration-1a \
  roblox-ai-studio-backend-integration-1a \
  >/dev/null 2>&1 || true

# Stop the Ollama test double started by start-two-repos.sh, if any.
frontend_dir="${INTEGRATION_FRONTEND_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)}"
double_pid_file="$frontend_dir/artifacts/integration-1a/ollama-test-double.pid"
if [[ -f "$double_pid_file" ]]; then
  kill "$(cat "$double_pid_file")" 2>/dev/null || true
  rm -f "$double_pid_file"
fi

rm -f \
  /tmp/integration-1a-backend-health.json \
  /tmp/integration-1a-frontend-health.json

printf 'INTEGRATION-1A containers stopped.\n'
