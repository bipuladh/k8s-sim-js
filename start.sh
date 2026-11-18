#!/bin/bash

# K8s Fake API Server - Quick Start Script

echo "🚀 K8s Fake API Server - Quick Start"
echo "======================================"
echo ""

COMPOSE_SCRIPT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/scripts/compose.sh"
if ! command -v podman &> /dev/null; then
    echo "❌ podman is not installed. Install with: brew install podman podman-compose"
    exit 1
fi
if ! command -v podman-compose &> /dev/null && ! podman compose version &> /dev/null 2>&1; then
    echo "❌ podman-compose is not installed. Install with: brew install podman-compose"
    exit 1
fi

# Parse command line arguments
NUM_PODS=${NUM_PODS:-100}
NUM_DEPLOYMENTS=${NUM_DEPLOYMENTS:-50}
NUM_SERVICES=${NUM_SERVICES:-50}
NUM_NODES=${NUM_NODES:-10}

while [[ $# -gt 0 ]]; do
    case $1 in
        --pods)
            NUM_PODS="$2"
            shift 2
            ;;
        --deployments)
            NUM_DEPLOYMENTS="$2"
            shift 2
            ;;
        --services)
            NUM_SERVICES="$2"
            shift 2
            ;;
        --nodes)
            NUM_NODES="$2"
            shift 2
            ;;
        --scale-test)
            NUM_PODS=5000
            NUM_DEPLOYMENTS=1000
            NUM_SERVICES=1000
            NUM_NODES=50
            echo "📊 Running in scale test mode!"
            shift
            ;;
        --help)
            echo "Usage: ./start.sh [OPTIONS]"
            echo ""
            echo "Options:"
            echo "  --pods NUM           Number of pods (default: 100)"
            echo "  --deployments NUM    Number of deployments (default: 50)"
            echo "  --services NUM       Number of services (default: 50)"
            echo "  --nodes NUM          Number of nodes (default: 10)"
            echo "  --scale-test         Run with high resource counts for scale testing"
            echo "  --help               Show this help message"
            exit 0
            ;;
        *)
            echo "Unknown option: $1"
            echo "Use --help to see available options"
            exit 1
            ;;
    esac
done

export NUM_PODS NUM_DEPLOYMENTS NUM_SERVICES NUM_NODES

echo "Configuration:"
echo "  Pods: $NUM_PODS"
echo "  Deployments: $NUM_DEPLOYMENTS"
echo "  Services: $NUM_SERVICES"
echo "  Nodes: $NUM_NODES"
echo ""

# Start the server
echo "🔧 Starting K8s Fake API Server..."
"$COMPOSE_SCRIPT" up -d

# Wait for server to be ready
echo "⏳ Waiting for server to be ready..."
sleep 3

# Check if server is running
if curl -s http://localhost:8443/api/v1/namespaces > /dev/null 2>&1; then
    echo ""
    echo "✅ Server is running!"
    echo ""
    echo "API Base URL: http://localhost:8443/api"
    echo ""
    echo "Example endpoints:"
    echo "  curl http://localhost:8443/api/v1/namespaces"
    echo "  curl http://localhost:8443/api/v1/pods"
    echo "  curl http://localhost:8443/api/v1/nodes"
    echo "  curl http://localhost:8443/api/apis/apps/v1/deployments"
    echo ""
    echo "To view logs:  ./scripts/compose.sh logs -f"
    echo "To stop:       ./scripts/compose.sh down"
else
    echo ""
    echo "⚠️  Server may still be starting. Check logs with:"
    echo "   ./scripts/compose.sh logs -f"
fi
