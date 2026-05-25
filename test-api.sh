#!/bin/bash

# Example test script for K8s Fake API Server
# This demonstrates how to interact with the mock API

API_BASE="http://localhost:8443/api"

echo "🧪 Testing K8s Fake API Server"
echo "==============================="
echo ""

# Test 1: List Namespaces
echo "1️⃣  Listing all namespaces..."
curl -s "${API_BASE}/v1/namespaces" | jq '.items[] | {name: .metadata.name, status: .status.phase}' 2>/dev/null || echo "Install jq for pretty output"
echo ""

# Test 2: List all pods
echo "2️⃣  Counting pods across all namespaces..."
PODS_COUNT=$(curl -s "${API_BASE}/v1/pods" | jq '.items | length' 2>/dev/null)
echo "Total pods: $PODS_COUNT"
echo ""

# Test 3: List pods in default namespace
echo "3️⃣  Listing pods in 'default' namespace..."
curl -s "${API_BASE}/v1/namespaces/default/pods" | jq '.items[0:3] | .[] | {name: .metadata.name, status: .status.phase}' 2>/dev/null || echo "Pods retrieved"
echo ""

# Test 4: List all nodes
echo "4️⃣  Listing all nodes..."
curl -s "${API_BASE}/v1/nodes" | jq '.items[] | {name: .metadata.name, status: .status.conditions[0].status}' 2>/dev/null || echo "Nodes retrieved"
echo ""

# Test 5: List deployments
echo "5️⃣  Counting deployments..."
DEPLOYMENTS_COUNT=$(curl -s "${API_BASE}/apis/apps/v1/deployments" | jq '.items | length' 2>/dev/null)
echo "Total deployments: $DEPLOYMENTS_COUNT"
echo ""

# Test 6: List services
echo "6️⃣  Counting services..."
SERVICES_COUNT=$(curl -s "${API_BASE}/v1/services" | jq '.items | length' 2>/dev/null)
echo "Total services: $SERVICES_COUNT"
echo ""

# Test 7: Get specific resource
echo "7️⃣  Getting first pod details..."
FIRST_POD=$(curl -s "${API_BASE}/v1/pods" | jq -r '.items[0] | "\(.metadata.namespace)/\(.metadata.name)"' 2>/dev/null)
if [ ! -z "$FIRST_POD" ]; then
    NAMESPACE=$(echo $FIRST_POD | cut -d'/' -f1)
    POD_NAME=$(echo $FIRST_POD | cut -d'/' -f2)
    echo "Fetching: $POD_NAME in namespace $NAMESPACE"
    curl -s "${API_BASE}/v1/namespaces/${NAMESPACE}/pods/${POD_NAME}" | jq '{name: .metadata.name, phase: .status.phase, ip: .status.podIP}' 2>/dev/null || echo "Pod retrieved"
fi
echo ""

# Performance test
echo "8️⃣  Performance test - 10 concurrent requests..."
START_TIME=$(date +%s%N)
for i in {1..10}; do
    curl -s "${API_BASE}/v1/pods" > /dev/null &
done
wait
END_TIME=$(date +%s%N)
ELAPSED=$((($END_TIME - $START_TIME) / 1000000))
echo "Completed 10 requests in ${ELAPSED}ms"
echo ""

echo "✅ Tests completed!"
echo ""
echo "💡 Tip: Install jq (brew install jq) for better JSON formatting"
