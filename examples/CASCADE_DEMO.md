# Example: Cascade Creation Demo

This demonstrates the built-in controllers automatically creating cascaded resources.

## Example 1: Deployment Creates Pods

```yaml
# deployment-cascade.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: my-web-app
  namespace: default
spec:
  replicas: 5
  selector:
    matchLabels:
      app: web
      tier: frontend
  template:
    metadata:
      labels:
        app: web
        tier: frontend
    spec:
      containers:
        - name: nginx
          image: nginx:1.21
```

**What happens automatically:**

1. You apply the deployment
2. **Deployment Controller** sees it (within 3 seconds)
3. Creates **5 pods** with names like `my-web-app-a7x3k`
4. Each pod gets:
   - Owner reference pointing to the deployment
   - Assigned to a random node
   - Container resources based on image (nginx = light resources)
5. Pods transition: `Pending` → `Running`
6. Deployment status updates: `availableReplicas`, `readyReplicas`

**Try it:**
```bash
# Apply deployment
npm run cli -- apply -f examples/deployment-cascade.yaml

# Wait 3-5 seconds, then check pods
npm run cli -- get pods -n default

# You'll see 5 pods automatically created!
npm run cli -- get pods -n default -o json | jq '.items[] | select(.metadata.ownerReferences[0].name == "my-web-app")'

# Check deployment status
npm run cli -- get deployment my-web-app -n default -o json | jq '.status'
```

## Example 2: Scale Deployment → Pods Scale

```bash
# Edit the deployment to have 10 replicas
# Apply it again
npm run cli -- apply -f deployment-cascade.yaml  # (change replicas: 10)

# Wait 3 seconds
# Check pods - you'll see 10 pods now!
npm run cli -- get pods -n default

# Scale down to 2
# (change replicas: 2 and apply)
# Wait 3 seconds
# Check - only 2 pods remain!
```

## Example 3: Node Creates System Pods

```yaml
# new-node.yaml
apiVersion: v1
kind: Node
metadata:
  name: worker-node-1
spec:
  podCIDR: 10.244.5.0/24
status:
  conditions:
    - type: Ready
      status: "True"
  addresses:
    - type: InternalIP
      address: 192.168.1.50
  capacity:
    cpu: "8"
    memory: 16Gi
    pods: "110"
  allocatable:
    cpu: "7"
    memory: 14Gi
    pods: "110"
  nodeInfo:
    kubeletVersion: v1.28.0
    osImage: Ubuntu 22.04.3 LTS
    architecture: amd64
```

**What happens automatically:**

1. You create the node
2. **Node Controller** sees it (within 10 seconds)
3. Creates system pods in `kube-system`:
   - `kube-proxy-worker-node-1`
   - `calico-node-worker-node-1` (CNI)
4. Existing DaemonSets create pods on this node

**Try it:**
```bash
npm run cli -- apply -f examples/new-node.yaml

# Wait 10 seconds
npm run cli -- get pods -n kube-system

# You'll see system pods for worker-node-1!
```

## Example 4: StatefulSet Creates Sequential Pods

```yaml
# statefulset-cascade.yaml
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: postgres-cluster
  namespace: default
spec:
  serviceName: postgres
  replicas: 3
  selector:
    matchLabels:
      app: postgres
  template:
    metadata:
      labels:
        app: postgres
    spec:
      containers:
        - name: postgres
          image: postgres:14
```

**What happens automatically:**

1. You apply the StatefulSet
2. **StatefulSet Controller** creates pods with ordinal names:
   - `postgres-cluster-0`
   - `postgres-cluster-1`
   - `postgres-cluster-2`
3. Each pod gets:
   - Owner reference to the StatefulSet
   - Higher resources (postgres = heavy)
   - Stable network identity

**Try it:**
```bash
npm run cli -- apply -f examples/statefulset-cascade.yaml

# Wait 5 seconds
npm run cli -- get pods -n default

# Notice the sequential names!
```

## Example 5: DaemonSet Creates Pod Per Node

```yaml
# daemonset-cascade.yaml
apiVersion: apps/v1
kind: DaemonSet
metadata:
  name: node-exporter
  namespace: default
spec:
  selector:
    matchLabels:
      app: node-exporter
  template:
    metadata:
      labels:
        app: node-exporter
    spec:
      containers:
        - name: node-exporter
          image: prom/node-exporter:latest
```

**What happens automatically:**

1. You apply the DaemonSet
2. **DaemonSet Controller** creates one pod **per node**
3. If you have 10 nodes, you get 10 pods
4. Each pod pinned to a specific node

**Try it:**
```bash
npm run cli -- apply -f examples/daemonset-cascade.yaml

# Wait 5 seconds
npm run cli -- get pods -n default

# Count should match node count!
npm run cli -- get nodes | wc -l
npm run cli -- get pods -n default | grep node-exporter | wc -l
```

## Example 6: Service Gets LoadBalancer IP

```yaml
# service-loadbalancer.yaml
apiVersion: v1
kind: Service
metadata:
  name: my-app-lb
  namespace: default
spec:
  type: LoadBalancer
  selector:
    app: web
  ports:
    - port: 80
      targetPort: 8080
```

**What happens automatically:**

1. You create the service
2. **Service Controller** sees it's type=LoadBalancer
3. Assigns external IP: `203.0.113.x`
4. Updates `status.loadBalancer.ingress`

**Try it:**
```bash
npm run cli -- apply -f examples/service-loadbalancer.yaml

# Wait 5 seconds
npm run cli -- get service my-app-lb -n default -o json | jq '.status'

# You'll see the assigned LoadBalancer IP!
```

## Complete Workflow Example

```yaml
# complete-app.yaml
---
apiVersion: v1
kind: Namespace
metadata:
  name: myapp
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: api
  namespace: myapp
spec:
  replicas: 3
  selector:
    matchLabels:
      app: api
  template:
    metadata:
      labels:
        app: api
    spec:
      containers:
        - name: api
          image: node:18-alpine
---
apiVersion: v1
kind: Service
metadata:
  name: api
  namespace: myapp
spec:
  type: LoadBalancer
  selector:
    app: api
  ports:
    - port: 80
      targetPort: 3000
---
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: database
  namespace: myapp
spec:
  serviceName: database
  replicas: 3
  selector:
    matchLabels:
      app: database
  template:
    metadata:
      labels:
        app: database
    spec:
      containers:
        - name: postgres
          image: postgres:14
```

**Apply everything:**
```bash
npm run cli -- apply -f examples/complete-app.yaml

# Wait 10 seconds
# Watch the magic happen
./scripts/compose.sh logs -f | grep Controller

# Check everything
npm run cli -- get all -n myapp
npm run cli -- get pods -n myapp
npm run cli -- get deployment -n myapp
npm run cli -- get statefulset -n myapp
npm run cli -- get service -n myapp -o json | jq '.items[].status'
```

**What you'll see:**
- Namespace created
- Deployment creates 3 pods: `api-xxxxx`
- StatefulSet creates 3 pods: `database-0`, `database-1`, `database-2`
- Service gets LoadBalancer IP
- All pods assigned to nodes
- All pods transition to Running
- Deployment/StatefulSet status updated

## Monitoring Controllers

```bash
# Watch controller logs
./scripts/compose.sh logs -f | grep "\[.*Controller\]"

# You'll see:
# [Deployment Controller] Scaling up my-web-app: creating 5 pod(s)
# [Node Controller] Created system pod: kube-proxy-worker-node-1
# [StatefulSet Controller] Created pod: postgres-cluster-0
# [DaemonSet Controller] Created pod: node-exporter-a7x3k on node-0
```

## Key Features

✅ **Automatic Pod Creation** - Deployments, StatefulSets, DaemonSets all create pods  
✅ **Scaling** - Change replicas and pods automatically scale up/down  
✅ **Owner References** - Pods reference their parent resources  
✅ **Sequential Naming** - StatefulSets use ordinal names  
✅ **Node Affinity** - DaemonSets create one pod per node  
✅ **System Pods** - Nodes get kube-proxy and CNI pods  
✅ **Resource Sizing** - Container resources based on image type  
✅ **Status Updates** - Parent resources get accurate status  
✅ **LoadBalancer IPs** - Services automatically get external IPs  
✅ **Realistic Behavior** - Matches real Kubernetes reconciliation  

## Tips

1. **Be patient** - Controllers run on intervals (3-10 seconds)
2. **Watch logs** - See what controllers are doing
3. **Check owner references** - Pods know their parents
4. **Scale dynamically** - Change replicas and reapply
5. **Test cascades** - Delete deployment, pods auto-delete too (TODO)

---

**This is real Kubernetes behavior!** 🎉
