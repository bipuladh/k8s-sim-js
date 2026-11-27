#!/bin/bash
# Start the full stack: mock K8s API server + ACM console (backend + plugins + bridge)
# Optionally includes the ODF MCO plugin if odf-console repo is found.
#
# Usage:
#   ./scripts/start-acm.sh [path-to-acm-console]
#
# Prerequisites:
#   - Build the OCP console bridge: cd <console-repo> && make build-backend
#   - Install ACM console deps: cd <acm-console> && npm ci
#   - (Optional) Install ODF console deps: cd <odf-console> && yarn install
#
# Ports:
#   8443  - Mock K8s API server (HTTPS)
#   4000  - ACM backend
#   3001  - MCE plugin dev server
#   3002  - ACM plugin dev server
#   3003  - ODF MCO plugin dev server (if odf-console found)
#   9000  - OCP console bridge

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
MOCK_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
ACM_DIR="${1:-}"
if [ -z "$ACM_DIR" ]; then
  ACM_DIR="$(cd "$MOCK_DIR/../acm/console" 2>/dev/null && pwd || echo "")"
fi
# Resolve to absolute path
if [ -n "$ACM_DIR" ] && [ -d "$ACM_DIR" ]; then
  ACM_DIR="$(cd "$ACM_DIR" && pwd)"
fi
OCP_CONSOLE_DIR="${OCP_CONSOLE_DIR:-}"
if [ -z "$OCP_CONSOLE_DIR" ]; then
  OCP_CONSOLE_DIR="$(cd "$MOCK_DIR/../console" 2>/dev/null && pwd || echo "")"
fi
ODF_CONSOLE_DIR="${ODF_CONSOLE_DIR:-}"
if [ -z "$ODF_CONSOLE_DIR" ]; then
  ODF_CONSOLE_DIR="$(cd "$MOCK_DIR/../odf-console" 2>/dev/null && pwd || echo "")"
fi

MOCK_PORT="${MOCK_PORT:-8443}"
BACKEND_PORT="${BACKEND_PORT:-4000}"
MCE_PORT="${MCE_PORT:-3001}"
ACM_PORT="${ACM_PORT:-3002}"
MCO_PORT="${MCO_PORT:-3003}"
CONSOLE_PORT="${CONSOLE_PORT:-9000}"

if [ -z "$ACM_DIR" ] || [ ! -d "$ACM_DIR" ]; then
  echo "ACM console repo not found. Pass the path as argument:"
  echo "  ./scripts/start-acm.sh /path/to/acm/console"
  exit 1
fi

if [ -z "$OCP_CONSOLE_DIR" ] || [ ! -f "$OCP_CONSOLE_DIR/bin/bridge" ]; then
  echo "OCP console bridge not found at ${OCP_CONSOLE_DIR:-<unset>}/bin/bridge"
  echo "Set OCP_CONSOLE_DIR or build: cd <console-repo> && make build-backend"
  exit 1
fi

# --- Generate certs for HTTPS ---
"$SCRIPT_DIR/gen-certs.sh" "$MOCK_DIR/certs"

# --- Ensure backend config dir exists (loadSettings pushes the SETTINGS SSE event) ---
mkdir -p "$ACM_DIR/backend/config"

# --- Write ACM backend .env ---
CA_CERT_B64=$(base64 < "$MOCK_DIR/certs/tls.crt" | tr -d '\n')
ACM_ENV="$ACM_DIR/backend/.env"
cat > "$ACM_ENV" <<ENVEOF
PORT=$BACKEND_PORT
NODE_ENV=development
CLUSTER_API_URL=https://localhost:${MOCK_PORT}/api/kubernetes
TOKEN=mock-token
DISABLE_EVENTS=false
SEARCH_API_URL=https://localhost:${MOCK_PORT}/api
CA_CERT=${CA_CERT_B64}
SERVICE_CA_CERT=${CA_CERT_B64}
NODE_TLS_REJECT_UNAUTHORIZED=0
ENVEOF
echo "Wrote $ACM_ENV"

# --- Cleanup on exit ---
PIDS=()
cleanup() {
  echo ""
  echo "Shutting down..."
  for pid in "${PIDS[@]}"; do
    kill "$pid" 2>/dev/null || true
  done
  wait 2>/dev/null
}
trap cleanup EXIT INT TERM

# --- 1. Start mock K8s API server ---
echo "Starting mock server on https://localhost:${MOCK_PORT}..."
(cd "$MOCK_DIR" && API_PORT="$MOCK_PORT" npx nest start --watch) &
PIDS+=($!)
sleep 4

# --- 2. Start ACM backend ---
echo "Starting ACM backend on port ${BACKEND_PORT}..."
(cd "$ACM_DIR" && NODE_TLS_REJECT_UNAUTHORIZED=0 npm run start:backend) &
PIDS+=($!)
sleep 3

# --- 3. Start ACM/MCE plugin dev servers ---
echo "Starting ACM plugin dev servers (MCE:${MCE_PORT}, ACM:${ACM_PORT})..."
(cd "$ACM_DIR" && npm run serve:plugins) &
PIDS+=($!)
sleep 3

# --- 4. (Optional) Start ODF MCO plugin dev server ---
PLUGINS="mce=http://localhost:${MCE_PORT},acm=http://localhost:${ACM_PORT}"
if [ -n "$ODF_CONSOLE_DIR" ] && [ -d "$ODF_CONSOLE_DIR" ]; then
  echo "Starting ODF MCO plugin dev server on port ${MCO_PORT}..."
  (cd "$ODF_CONSOLE_DIR" && PLUGIN=mco I8N_NS=plugin__odf-multicluster-console \
    yarn build:generate && \
    cd "$ODF_CONSOLE_DIR" && PLUGIN=mco I8N_NS=plugin__odf-multicluster-console \
    yarn tsx ./node_modules/.bin/webpack serve -c ./webpack.config.ts --port "$MCO_PORT" --progress) &
  PIDS+=($!)
  PLUGINS="${PLUGINS},odf-multicluster-console=http://localhost:${MCO_PORT}"
  sleep 3
else
  echo "ODF console repo not found at ${ODF_CONSOLE_DIR:-<unset>}, skipping MCO plugin."
  echo "  Set ODF_CONSOLE_DIR or place odf-console next to this repo."
fi

# --- 5. Start OCP console bridge ---
echo "Starting OCP console bridge on http://localhost:${CONSOLE_PORT}..."

export BRIDGE_USER_AUTH=disabled
export BRIDGE_K8S_MODE=off-cluster
export BRIDGE_K8S_MODE_OFF_CLUSTER_ENDPOINT="https://localhost:${MOCK_PORT}/api/kubernetes"
export BRIDGE_K8S_MODE_OFF_CLUSTER_SKIP_VERIFY_TLS=true
export BRIDGE_K8S_AUTH_BEARER_TOKEN=mock-token
export BRIDGE_USER_SETTINGS_LOCATION=localstorage
export BRIDGE_PLUGINS="$PLUGINS"
export BRIDGE_PLUGIN_PROXY="{\"services\": [{\"consoleAPIPath\": \"/api/proxy/plugin/mce/console/\", \"endpoint\":\"https://localhost:${BACKEND_PORT}\",\"authorize\":true}, {\"consoleAPIPath\": \"/api/proxy/plugin/acm/console/\", \"endpoint\":\"https://localhost:${BACKEND_PORT}\",\"authorize\":true}]}"

(cd "$OCP_CONSOLE_DIR" && ./bin/bridge \
  --k8s-mode-off-cluster-thanos="https://localhost:${MOCK_PORT}/api/prometheus") &
PIDS+=($!)

echo ""
echo "=== All services started ==="
echo "  Mock K8s API:  https://localhost:${MOCK_PORT}/api"
echo "  ACM Backend:   https://localhost:${BACKEND_PORT}"
echo "  MCE Plugin:    http://localhost:${MCE_PORT}"
echo "  ACM Plugin:    http://localhost:${ACM_PORT}"
[ -d "${ODF_CONSOLE_DIR:-}" ] && echo "  MCO Plugin:    http://localhost:${MCO_PORT}"
echo "  Console:       http://localhost:${CONSOLE_PORT}"
echo ""
echo "Press Ctrl+C to stop all services"

wait
