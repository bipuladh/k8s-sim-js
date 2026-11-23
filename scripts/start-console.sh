#!/bin/bash
# Start OpenShift Console pointed at the mock K8s API server
# Usage: ./scripts/start-console.sh [path-to-console-repo]
#
# Dynamic plugins:
#   BRIDGE_PLUGINS="odf-console=http://localhost:9001" ./scripts/start-console.sh
#
# Then in the plugin repo (e.g. odf-console): yarn dev

CONSOLE_DIR="${1:-../console}"
MOCK_PORT="${MOCK_PORT:-8444}"

if [ ! -f "$CONSOLE_DIR/bin/bridge" ]; then
  echo "Bridge binary not found at $CONSOLE_DIR/bin/bridge"
  echo "Build it first: cd $CONSOLE_DIR && make build-backend"
  exit 1
fi

export BRIDGE_USER_AUTH=disabled
export BRIDGE_K8S_MODE=off-cluster
export BRIDGE_K8S_MODE_OFF_CLUSTER_ENDPOINT="http://localhost:${MOCK_PORT}/api/kubernetes"
export BRIDGE_K8S_MODE_OFF_CLUSTER_SKIP_VERIFY_TLS=true
export BRIDGE_USER_SETTINGS_LOCATION=localstorage
export BRIDGE_K8S_AUTH_BEARER_TOKEN=mock-token
export BRIDGE_PLUGINS="${BRIDGE_PLUGINS:-}"
export BRIDGE_PLUGIN_PROXY="${BRIDGE_PLUGIN_PROXY:-}"

echo "Starting console bridge → mock server on port ${MOCK_PORT}"
[ -n "$BRIDGE_PLUGINS" ] && echo "Plugins: $BRIDGE_PLUGINS"
echo "Console will be at http://localhost:9000"

cd "$CONSOLE_DIR" && ./bin/bridge \
  --k8s-mode-off-cluster-thanos="http://localhost:${MOCK_PORT}/api/prometheus"
