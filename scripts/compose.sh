#!/bin/bash
# Run compose commands via Podman (podman-compose or podman compose).
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
COMPOSE_FILE="${COMPOSE_FILE:-$PROJECT_ROOT/docker-compose.yml}"

if ! command -v podman &>/dev/null; then
  echo "❌ podman is not installed. Install with: brew install podman" >&2
  exit 1
fi

if command -v podman-compose &>/dev/null; then
  exec podman-compose -f "$COMPOSE_FILE" "$@"
elif podman compose version &>/dev/null 2>&1; then
  exec podman compose -f "$COMPOSE_FILE" "$@"
else
  echo "❌ podman-compose is not installed. Install with: brew install podman-compose" >&2
  exit 1
fi
