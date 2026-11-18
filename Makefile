.PHONY: help install build start stop restart logs test clean dev scale-test cli

COMPOSE := ./scripts/compose.sh

help: ## Show this help message
	@echo "K8s Fake API Server v2.0 - Available commands:"
	@echo ""
	@grep -E '^[a-zA-Z_:-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-20s\033[0m %s\n", $$1, $$2}'

install: ## Install dependencies
	npm install

build: ## Build the application (server + CLI)
	npm run build

dev: ## Run in development mode
	npm run start:dev

start: ## Start the server with Podman
	$(COMPOSE) up -d
	@echo "Server starting... wait a few seconds then run 'make test'"

stop: ## Stop the server
	$(COMPOSE) down

restart: stop start ## Restart the server

logs: ## View server logs
	$(COMPOSE) logs -f

test: ## Run API tests
	./test-api.sh

cli: ## Run CLI (usage: make cli ARGS="get pods")
	npm run cli -- $(ARGS)

# Examples
example-db: ## Try database CRD example
	npm run cli -- apply -f examples/database-crd.yaml
	npm run cli -- controller:register examples/database-controller.js
	@echo "Database example applied! Check with: make cli ARGS='get databases -n default'"

example-autoscaler: ## Try autoscaler example
	npm run cli -- apply -f examples/autoscaler-crd.yaml
	npm run cli -- controller:register examples/autoscaler-controller.js
	@echo "AutoScaler example applied! Check with: make cli ARGS='get autoscalers -n default'"

# Scaling
scale-test: ## Start with high resource counts for scale testing
	NUM_PODS=5000 NUM_DEPLOYMENTS=1000 NUM_SERVICES=1000 NUM_NODES=50 $(COMPOSE) up -d
	@echo "Scale test mode: 5000 pods, 1000 deployments, 1000 services, 50 nodes"

medium-scale: ## Start with medium resource counts
	NUM_PODS=1000 NUM_DEPLOYMENTS=200 NUM_SERVICES=200 NUM_NODES=20 $(COMPOSE) up -d
	@echo "Medium scale mode: 1000 pods, 200 deployments, 200 services, 20 nodes"

clean: ## Clean up containers and build artifacts
	$(COMPOSE) down -v
	rm -rf node_modules dist

rebuild: clean install build ## Clean and rebuild everything

status: ## Check server status
	@curl -s http://localhost:8443/api/v1/namespaces > /dev/null 2>&1 && echo "✅ Server is running" || echo "❌ Server is not running"

# Quick checks
list-pods: ## Quick check - list pod count
	@curl -s http://localhost:8443/api/v1/pods | jq '.items | length' 2>/dev/null || echo "Server not running or jq not installed"

list-nodes: ## Quick check - list nodes
	@curl -s http://localhost:8443/api/v1/nodes | jq '.items[] | .metadata.name' 2>/dev/null || echo "Server not running or jq not installed"

list-crds: ## List all CRDs
	npm run cli -- get crds

list-controllers: ## List all controllers
	npm run cli -- controller:list

list-hooks: ## List all hooks
	npm run cli -- hook:list

list-logs: ## List all log sources
	npm run cli -- logs:list

view-logs: ## View logs for a source (usage: make view-logs SOURCE=deployment-controller)
	npm run cli -- logs $(SOURCE)

clear-logs: ## Clear all logs
	npm run cli -- logs:clear

# Hook examples
hook-validate-labels: ## Register pod label validation hook
	npm run cli -- hook:create validate-pod-labels Pod pre-create validating -f examples/hooks/validate-pod-labels.js

hook-autoscale: ## Register deployment autoscaling hook
	npm run cli -- hook:create autoscale-deployment Deployment post-create mutating -f examples/hooks/autoscale-deployment.js

# Browser Extension
package-extension: ## Build browser extension package
	npm run build:extension

install-extension: ## Instructions to install browser extension
	@echo "📦 Browser Extension Installation:"
	@echo ""
	@echo "1. Open Chrome/Edge"
	@echo "2. Navigate to: chrome://extensions/"
	@echo "3. Enable 'Developer mode' (toggle in top right)"
	@echo "4. Click 'Load unpacked'"
	@echo "5. Select: $(PWD)/browser-extension/"
	@echo ""
	@echo "See browser-extension/README.md for details"
