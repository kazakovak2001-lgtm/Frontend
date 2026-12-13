#!/usr/bin/env bash
set -euo pipefail

: "${INTEGRATION_FRONTEND_DIR:?Source integration.env first}"
: "${INTEGRATION_BACKEND_DIR:?Source integration.env first}"
: "${INTEGRATION_FRONTEND_SHA:?Source integration.env first}"
: "${INTEGRATION_BACKEND_SHA:?Source integration.env first}"
export INTEGRATION_FRONTEND_DIR INTEGRATION_BACKEND_DIR
export INTEGRATION_FRONTEND_SHA INTEGRATION_BACKEND_SHA

backend_container="roblox-ai-studio-backend-integration-1a"
frontend_container="roblox-ai-studio-frontend-integration-1a"
backend_image="roblox-ai-studio-backend:integration-1a"
frontend_image="roblox-ai-studio-frontend:integration-1a"
api_url="http://127.0.0.1:5051/api"
socket_url="http://127.0.0.1:5051"
frontend_origin="http://127.0.0.1:4173"
evidence_dir="$INTEGRATION_FRONTEND_DIR/artifacts/integration-1a"
backend_health="$evidence_dir/backend-health.json"
frontend_health="$evidence_dir/frontend-health.json"

mkdir -p "$evidence_dir"
# integration.env holds HEAD SHAs; the verifier expects manifest pins or nothing.
env -u INTEGRATION_FRONTEND_SHA -u INTEGRATION_BACKEND_SHA \
  node "$INTEGRATION_FRONTEND_DIR/scripts/integration/verify-paired-repositories.mjs"

# Ollama is the only permitted LLM provider and the backend answers 503 on the
# chat and concept routes without one. There is no real model here, so use the
# backend repository's Ollama protocol test double. It proves the HTTP contract
# and persistence plumbing only, not generated content quality.
#
# The double is a test fixture, not part of the product under test. The pinned
# checkout may predate it, so take the script from the trusted release branch
# tip; the product stays the exact pinned commit.
ollama_double_port=11435
ollama_double="$evidence_dir/ollama-test-double.mjs"
ollama_double_log="$evidence_dir/ollama-test-double.log"
ollama_args=()
if [[ -f "$INTEGRATION_BACKEND_DIR/scripts/ci/ollama-test-double.mjs" ]]; then
  cp "$INTEGRATION_BACKEND_DIR/scripts/ci/ollama-test-double.mjs" "$ollama_double"
elif git -C "$INTEGRATION_BACKEND_DIR" fetch --no-tags origin release/cutover-1e-candidate >/dev/null 2>&1 && \
  git -C "$INTEGRATION_BACKEND_DIR" show FETCH_HEAD:scripts/ci/ollama-test-double.mjs >"$ollama_double" 2>/dev/null; then
  :
else
  echo "Ollama test double unavailable; the contract needs a real Ollama" >&2
  rm -f "$ollama_double"
fi
if [[ -s "$ollama_double" ]]; then
  pkill -f "ollama-test-double.mjs" >/dev/null 2>&1 || true
  nohup env PORT="$ollama_double_port" HOST=0.0.0.0 \
    node "$ollama_double" >"$ollama_double_log" 2>&1 &
  for attempt in $(seq 1 15); do
    if curl --fail --silent "http://127.0.0.1:$ollama_double_port/api/tags" >/dev/null; then
      break
    fi
    if [[ "$attempt" -eq 15 ]]; then
      cat "$ollama_double_log" >&2 || true
      exit 1
    fi
    sleep 1
  done
  ollama_args=(
    --add-host host.docker.internal:host-gateway
    --env "OLLAMA_URL=http://host.docker.internal:$ollama_double_port"
    --env OLLAMA_MODEL=test-double
  )
fi

docker rm --force "$frontend_container" "$backend_container" >/dev/null 2>&1 || true

docker build \
  --file "$INTEGRATION_BACKEND_DIR/Dockerfile.backend" \
  --label "org.opencontainers.image.revision=$INTEGRATION_BACKEND_SHA" \
  --tag "$backend_image" \
  "$INTEGRATION_BACKEND_DIR"

docker run --detach \
  --name "$backend_container" \
  --publish 5051:5000 \
  --env NODE_ENV=production \
  --env PORT=5000 \
  --env STORAGE_PROVIDER=inmemory \
  --env ALLOW_INMEMORY_STORAGE_IN_PRODUCTION=true \
  --env FRONTEND_URL="$frontend_origin" \
  "${ollama_args[@]}" \
  "$backend_image" >/dev/null

for attempt in $(seq 1 30); do
  if curl --fail --silent "$socket_url/health" >"$backend_health" && \
    grep --quiet '"status":"healthy"' "$backend_health"; then
    break
  fi
  if [[ "$attempt" -eq 30 ]]; then
    docker logs "$backend_container" >&2 || true
    exit 1
  fi
  sleep 1
done

docker build \
  --build-arg VITE_API_URL="$api_url" \
  --build-arg VITE_SOCKET_URL="$socket_url" \
  --label "org.opencontainers.image.revision=$INTEGRATION_FRONTEND_SHA" \
  --tag "$frontend_image" \
  "$INTEGRATION_FRONTEND_DIR"

docker run --detach \
  --name "$frontend_container" \
  --publish 4173:3000 \
  --env PORT=3000 \
  --env HOST=0.0.0.0 \
  --env PUBLIC_ORIGIN="$frontend_origin" \
  "$frontend_image" >/dev/null

for attempt in $(seq 1 30); do
  if curl --fail --silent "$frontend_origin/health" >"$frontend_health" && \
    grep --quiet '"status":"healthy"' "$frontend_health"; then
    break
  fi
  if [[ "$attempt" -eq 30 ]]; then
    docker logs "$frontend_container" >&2 || true
    exit 1
  fi
  sleep 1
done

npm --prefix "$INTEGRATION_FRONTEND_DIR" install --no-save --package-lock=false playwright@1.57.0
npm --prefix "$INTEGRATION_FRONTEND_DIR" exec -- playwright install chromium
E2E_API_URL="$api_url" \
E2E_FRONTEND_ORIGIN="$frontend_origin" \
  node "$INTEGRATION_FRONTEND_DIR/scripts/integration/browser-runtime-smoke.mjs" \
  >"$evidence_dir/browser-runtime.json"

E2E_API_URL="$api_url" \
E2E_SOCKET_URL="$socket_url" \
E2E_CONTRACT_MODE=production \
E2E_BACKEND_SHA="$INTEGRATION_BACKEND_SHA" \
E2E_FRONTEND_SHA="$INTEGRATION_FRONTEND_SHA" \
E2E_BACKEND_NODE_ENV=production \
E2E_STORAGE_PROVIDER=inmemory \
E2E_FRONTEND_ORIGIN="$frontend_origin" \
E2E_EVIDENCE_PATH="$evidence_dir/contract.json" \
  npm --prefix "$INTEGRATION_FRONTEND_DIR" run test:e2e:integration

printf 'Frontend: %s\nBackend: %s\n' "$frontend_origin" "$socket_url"
