#!/bin/bash
# Generate self-signed TLS certs for the mock server
# Certs land in ./certs/ and are gitignored

set -euo pipefail

CERT_DIR="${1:-certs}"
mkdir -p "$CERT_DIR"

if [ -f "$CERT_DIR/tls.crt" ] && [ -f "$CERT_DIR/tls.key" ]; then
  echo "Certs already exist in $CERT_DIR/, skipping"
  exit 0
fi

openssl req -x509 -nodes -days 365 \
  -newkey rsa:2048 \
  -keyout "$CERT_DIR/tls.key" \
  -out "$CERT_DIR/tls.crt" \
  -subj "/CN=localhost" \
  -addext "subjectAltName=DNS:localhost,IP:127.0.0.1,IP:::1" \
  2>/dev/null

echo "Generated self-signed certs in $CERT_DIR/"
