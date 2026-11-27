#!/bin/bash
# Start OpenShift Console pointed at the mock K8s API server
#
# Usage:
#   ./scripts/start-console.sh [path-to-console-repo]
#
# Dynamic plugins (e.g. ACM):
#   BRIDGE_PLUGINS="mce=http://localhost:3001,acm=http://localhost:3002" ./scripts/start-console.sh
#
# For the full ACM stack, use start-acm.sh instead.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
MOCK_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
CONSOLE_DIR="${1:-../console}"

# Read API_PORT from .env so we hit the same port the server actually uses
if [ -f "$MOCK_DIR/.env" ]; then
  eval "$(grep '^API_PORT=' "$MOCK_DIR/.env")"
fi
MOCK_PORT="${MOCK_PORT:-${API_PORT:-8443}}"

if [ ! -f "$CONSOLE_DIR/bin/bridge" ]; then
  echo "Bridge binary not found at $CONSOLE_DIR/bin/bridge"
  echo "Build it first: cd $CONSOLE_DIR && make build-backend"
  exit 1
fi

# Use HTTPS if certs exist, HTTP otherwise
if [ -f "$MOCK_DIR/certs/tls.crt" ]; then
  PROTO="https"
else
  PROTO="http"
fi

export BRIDGE_USER_AUTH=disabled
export BRIDGE_K8S_MODE=off-cluster
export BRIDGE_K8S_MODE_OFF_CLUSTER_ENDPOINT="${PROTO}://localhost:${MOCK_PORT}/api/kubernetes"
export BRIDGE_K8S_MODE_OFF_CLUSTER_SKIP_VERIFY_TLS=true
export BRIDGE_USER_SETTINGS_LOCATION=localstorage
export BRIDGE_K8S_AUTH_BEARER_TOKEN=mock-token
export BRIDGE_PLUGINS="${BRIDGE_PLUGINS:-}"
export BRIDGE_PLUGIN_PROXY="${BRIDGE_PLUGIN_PROXY:-}"

echo "Starting console bridge -> mock server on ${PROTO}://localhost:${MOCK_PORT}"
[ -n "$BRIDGE_PLUGINS" ] && echo "Plugins: $BRIDGE_PLUGINS"
echo "Console will be at http://localhost:9000"

cd "$CONSOLE_DIR" && ./bin/bridge \
  --k8s-mode-off-cluster-thanos="${PROTO}://localhost:${MOCK_PORT}/api/prometheus"
