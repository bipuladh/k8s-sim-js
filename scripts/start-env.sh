#!/bin/bash
# Start the full mock environment: k8s-sim-js + console bridge.
# Designed for CI (GitHub Actions) but works locally too.
#
# Prerequisites:
#   - k8s-sim-js built:  npm run build          (creates dist/)
#   - Console built:     ./build-backend.sh      (creates bin/bridge)
#                        ./build-frontend.sh     (creates frontend/public/dist/)
#
# Usage:
#   ./scripts/start-env.sh --console ../console --platform aws
#   ./scripts/start-env.sh --console ../console --platform aws \
#       --plugins "odf-console=http://localhost:9001"
#
# Options:
#   --console PATH      Path to openshift/console repo (required)
#   --platform NAME     Platform to simulate: aws, hci, baremetal (default: none)
#   --plugins SPEC      BRIDGE_PLUGINS value, e.g. "odf-console=http://localhost:9001"
#   --port PORT         k8s-sim-js port (default: 8443)
#   --build             Build k8s-sim-js and console if not already built

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

CONSOLE_DIR=""
PLATFORM=""
PLUGINS=""
PORT=""
BUILD=false

while [[ $# -gt 0 ]]; do
  case "$1" in
    --console)   CONSOLE_DIR="$2"; shift 2 ;;
    --platform)  PLATFORM="$2"; shift 2 ;;
    --plugins)   PLUGINS="$2"; shift 2 ;;
    --port)      PORT="$2"; shift 2 ;;
    --build)     BUILD=true; shift ;;
    *) echo "Unknown option: $1" >&2; exit 1 ;;
  esac
done

if [ -z "$CONSOLE_DIR" ]; then
  echo "Usage: $0 --console <path-to-console-repo> [--platform aws] [--plugins ...] [--build]" >&2
  exit 1
fi

CONSOLE_DIR="$(cd "$CONSOLE_DIR" && pwd)"

# Auto-detect port from .env if not specified
if [ -z "$PORT" ]; then
  if [ -f "$PROJECT_DIR/.env" ]; then
    eval "$(grep '^API_PORT=' "$PROJECT_DIR/.env")"
  fi
  PORT="${API_PORT:-8443}"
fi

# Detect protocol from certs
if [ -f "$PROJECT_DIR/certs/tls.crt" ]; then
  PROTO="https"
else
  PROTO="http"
fi

# --- Build if requested ---

if [ "$BUILD" = true ]; then
  echo "Building k8s-sim-js..."
  (cd "$PROJECT_DIR" && npm ci --legacy-peer-deps && npm run build)

  echo "Building console bridge..."
  (cd "$CONSOLE_DIR" && ./build-backend.sh)

  echo "Building console frontend..."
  (cd "$CONSOLE_DIR" && ./build-frontend.sh)
fi

# --- Verify prerequisites ---

if [ ! -f "$PROJECT_DIR/dist/main.js" ]; then
  echo "k8s-sim-js not built. Run 'npm run build' or pass --build." >&2
  exit 1
fi

if [ ! -f "$CONSOLE_DIR/bin/bridge" ]; then
  echo "Console bridge not built. Run 'build-backend.sh' in console repo or pass --build." >&2
  exit 1
fi

# --- Start k8s-sim-js ---

echo "Starting k8s-sim-js on port ${PORT}..."
API_PORT="$PORT" API_HOST="0.0.0.0" node "$PROJECT_DIR/dist/main.js" &
SIM_PID=$!

cleanup() {
  echo "Stopping services..."
  kill "$SIM_PID" 2>/dev/null || true
  [ -n "${BRIDGE_PID:-}" ] && kill "$BRIDGE_PID" 2>/dev/null || true
  wait 2>/dev/null
}
trap cleanup EXIT

# Wait for k8s-sim-js
echo "Waiting for k8s-sim-js..."
timeout 30 bash -c "until curl -ksf ${PROTO}://localhost:${PORT}/version >/dev/null 2>&1; do sleep 0.5; done"
echo "k8s-sim-js is ready."

# --- Apply platform ---

if [ -n "$PLATFORM" ]; then
  "$SCRIPT_DIR/setup-platform.sh" --platform "$PLATFORM" --server "${PROTO}://localhost:${PORT}"
fi

# --- Start console bridge ---

export BRIDGE_USER_AUTH=disabled
export BRIDGE_K8S_MODE=off-cluster
export BRIDGE_K8S_MODE_OFF_CLUSTER_ENDPOINT="${PROTO}://localhost:${PORT}/api/kubernetes"
export BRIDGE_K8S_MODE_OFF_CLUSTER_SKIP_VERIFY_TLS=true
export BRIDGE_USER_SETTINGS_LOCATION=localstorage
export BRIDGE_K8S_AUTH_BEARER_TOKEN=mock-token
export BRIDGE_PLUGINS="${PLUGINS}"
export BRIDGE_PLUGIN_PROXY="${BRIDGE_PLUGIN_PROXY:-}"

echo "Starting console bridge..."
(cd "$CONSOLE_DIR" && ./bin/bridge \
  --k8s-mode-off-cluster-thanos="${PROTO}://localhost:${PORT}/api/prometheus" \
) &
BRIDGE_PID=$!

# Wait for console
echo "Waiting for console on http://localhost:9000..."
timeout 60 bash -c 'until curl -sf http://localhost:9000 >/dev/null 2>&1; do sleep 1; done'

echo ""
echo "========================================"
echo "  Mock environment is ready"
echo "  k8s-sim-js:  ${PROTO}://localhost:${PORT}"
echo "  Console:     http://localhost:9000"
[ -n "$PLATFORM" ] && echo "  Platform:    ${PLATFORM}"
[ -n "$PLUGINS" ] && echo "  Plugins:     ${PLUGINS}"
echo "========================================"
echo ""

# Keep running until interrupted
wait
