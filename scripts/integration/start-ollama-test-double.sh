#!/usr/bin/env bash
# Starts the backend's Ollama protocol test double for integration jobs.
#
# The pinned backend answers chat and generation requests with 503 when no
# Ollama provider is configured. The double is a deterministic protocol
# stand-in, not a model: a green run proves HTTP and persistence plumbing only,
# never generated content quality.
#
# The script is not present at the pinned backend commit, so it is read from one
# exact later commit that must be on the trusted release branch.
#
# Usage: start-ollama-test-double.sh <backend-dir> <output-dir>
set -euo pipefail

backend_dir="${1:?backend directory required}"
output_dir="${2:?output directory required}"
double_commit="5d020c6527845e6a0637ae26ed383b81dd43634a"
double_path="scripts/ci/ollama-test-double.mjs"
release_branch="release/cutover-1e-candidate"
port="${OLLAMA_TEST_DOUBLE_PORT:-11435}"

git -C "$backend_dir" fetch --no-tags origin "$release_branch"
git -C "$backend_dir" merge-base --is-ancestor "$double_commit" FETCH_HEAD || {
  echo "Test double commit $double_commit is not on $release_branch" >&2
  exit 1
}

mkdir -p "$output_dir"
git -C "$backend_dir" show "$double_commit:$double_path" \
  >"$output_dir/ollama-test-double.mjs"

nohup env PORT="$port" HOST=0.0.0.0 \
  node "$output_dir/ollama-test-double.mjs" \
  >"$output_dir/ollama-test-double.log" 2>&1 &
echo $! >"$output_dir/ollama-test-double.pid"

pid="$(cat "$output_dir/ollama-test-double.pid")"
for attempt in $(seq 1 15); do
  if curl --fail --silent "http://127.0.0.1:$port/api/tags" >/dev/null; then
    # On success the process is left running for the caller to stop.
    echo "Ollama test double ready on port $port (commit $double_commit)"
    exit 0
  fi
  sleep 1
done

# Not ready in time: do not leave a late starter holding the port.
cat "$output_dir/ollama-test-double.log" || true
kill "$pid" 2>/dev/null || true
wait "$pid" 2>/dev/null || true
exit 1
