#!/bin/bash
# Configure the mock K8s API server for a specific cloud platform.
#
# Usage:
#   ./scripts/setup-platform.sh --platform aws
#   ./scripts/setup-platform.sh --platform aws --server http://localhost:8443 --wait
#
# Platforms: aws (more coming: hci, baremetal)
#
# Options:
#   --platform PLATFORM   Platform to simulate (required)
#   --server URL          Mock server URL (default: http://localhost:8443)
#   --wait                Wait for the server to be ready before applying
#   --kubeconfig PATH     Path to write a temporary kubeconfig (default: auto)

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

PLATFORM=""
SERVER=""
WAIT=false
KUBECONFIG_PATH=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --platform)  PLATFORM="$2"; shift 2 ;;
    --server)    SERVER="$2"; shift 2 ;;
    --wait)      WAIT=true; shift ;;
    --kubeconfig) KUBECONFIG_PATH="$2"; shift 2 ;;
    *) echo "Unknown option: $1" >&2; exit 1 ;;
  esac
done

if [ -z "$PLATFORM" ]; then
  echo "Usage: $0 --platform <aws|hci|baremetal> [--server URL] [--wait]" >&2
  exit 1
fi

# Auto-detect protocol and port from .env / certs if --server not given
if [ -z "$SERVER" ]; then
  if [ -f "$PROJECT_DIR/.env" ]; then
    eval "$(grep '^API_PORT=' "$PROJECT_DIR/.env")"
  fi
  MOCK_PORT="${API_PORT:-8443}"
  if [ -f "$PROJECT_DIR/certs/tls.crt" ]; then
    SERVER="https://localhost:${MOCK_PORT}"
  else
    SERVER="http://localhost:${MOCK_PORT}"
  fi
fi

PLATFORM_FILE="$PROJECT_DIR/platforms/${PLATFORM}.yaml"
if [ ! -f "$PLATFORM_FILE" ]; then
  echo "Platform file not found: $PLATFORM_FILE" >&2
  echo "Available platforms:" >&2
  ls "$PROJECT_DIR/platforms/"*.yaml 2>/dev/null | xargs -I{} basename {} .yaml | sed 's/^/  /' >&2
  exit 1
fi

# Create a temporary kubeconfig pointing at the mock server
if [ -z "$KUBECONFIG_PATH" ]; then
  KUBECONFIG_PATH="$(mktemp)"
  trap "rm -f $KUBECONFIG_PATH" EXIT
fi

cat > "$KUBECONFIG_PATH" <<EOF
apiVersion: v1
kind: Config
clusters:
  - cluster:
      server: ${SERVER}
      insecure-skip-tls-verify: true
    name: mock
contexts:
  - context:
      cluster: mock
      user: mock-user
    name: mock
current-context: mock
users:
  - name: mock-user
    user:
      token: mock-token
EOF

export KUBECONFIG="$KUBECONFIG_PATH"

# Pick oc or kubectl — whichever is available
if command -v oc &>/dev/null; then
  KUBE_CMD=oc
elif command -v kubectl &>/dev/null; then
  KUBE_CMD=kubectl
else
  echo "Neither oc nor kubectl found in PATH" >&2
  exit 1
fi

# Wait for server readiness
if [ "$WAIT" = true ]; then
  echo "Waiting for mock server at ${SERVER}..."
  timeout 60 bash -c "until curl -ksf ${SERVER}/version >/dev/null 2>&1; do sleep 1; done"
  echo "Server is ready."
fi

echo "Applying platform: ${PLATFORM}"
$KUBE_CMD apply -f "$PLATFORM_FILE"

# Verify
echo ""
echo "Platform: $($KUBE_CMD get infrastructure cluster -o jsonpath='{.status.platform}' 2>/dev/null || echo 'N/A')"
echo "Nodes:    $($KUBE_CMD get nodes --no-headers 2>/dev/null | wc -l | tr -d ' ')"
echo "SCs:      $($KUBE_CMD get sc --no-headers 2>/dev/null | awk '{print $1}' | paste -sd, -)"
echo ""
echo "Done. Platform '${PLATFORM}' is ready."
