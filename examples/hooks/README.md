# Hook Examples

Hooks allow you to inject JavaScript code that intercepts resource operations **before** and **after** controllers run.

## What Are Hooks?

Hooks are similar to Kubernetes Admission Webhooks:
- **Validating Hooks** - Reject resources that don't meet requirements
- **Mutating Hooks** - Modify resources automatically

## Hook Phases

- `pre-create` - Before resource is created
- `post-create` - After resource is created
- `pre-update` - Before resource is updated
- `post-update` - After resource is updated
- `pre-delete` - Before resource is deleted
- `post-delete` - After resource is deleted

## Hook Function Signature

```javascript
module.exports = function(resource, context) {
  // Your logic here
  
  return {
    allowed: true | false,     // Whether to allow the operation
    message: 'Rejection reason', // Error message (if allowed=false)
    modifiedResource: resource,  // Modified resource (mutating hooks)
    warnings: ['Warning 1'],     // Optional warnings
  };
};
```

### Context Object
```javascript
{
  operation: 'create' | 'update' | 'delete',
  namespace: 'default',
  user: 'admin',      // Future
  dryRun: false,      // Future
}
```

## Examples

### 1. Validate Pod Labels

**File**: `validate-pod-labels.js`

```bash
npm run cli -- hook:create examples/hooks/validate-pod-labels.js \
  --name validate-pod-labels \
  --resource Pod \
  --phase pre-create \
  --type validating \
  --description "Ensure pods have required labels"
```

**What it does:**
- Requires `app` and `env` labels
- Validates `env` is one of: dev, staging, production
- Warns when creating in production

**Try it:**
```bash
# This will FAIL (missing labels)
cat <<EOF | npm run cli -- apply -f -
apiVersion: v1
kind: Pod
metadata:
  name: test-pod
  namespace: default
spec:
  containers:
    - name: nginx
      image: nginx:1.21
EOF

# This will SUCCEED
cat <<EOF | npm run cli -- apply -f -
apiVersion: v1
kind: Pod
metadata:
  name: test-pod
  namespace: default
  labels:
    app: myapp
    env: dev
spec:
  containers:
    - name: nginx
      image: nginx:1.21
EOF
```

### 2. Add Pod Annotations (Mutating)

**File**: `add-pod-annotations.js`

```bash
npm run cli -- hook:create examples/hooks/add-pod-annotations.js \
  --name add-pod-annotations \
  --resource Pod \
  --phase pre-create \
  --type mutating \
  --description "Automatically add standard annotations"
```

**What it does:**
- Adds `created-by` annotation
- Adds `creation-timestamp`
- Adds `instance-id`
- Adds `namespace`

**Try it:**
```bash
# Create a deployment (which creates pods)
npm run cli -- apply -f examples/deployment-cascade.yaml

# Wait 5 seconds, then check pod annotations
npm run cli -- get pods -n default -o json | jq '.items[0].metadata.annotations'
```

### 3. Validate Deployment Naming

**File**: `validate-deployment-naming.js`

```bash
npm run cli -- hook:create examples/hooks/validate-deployment-naming.js \
  --name validate-deployment-naming \
  --resource Deployment \
  --phase pre-create \
  --type validating \
  --description "Enforce naming conventions"
```

**What it does:**
- Name must start with lowercase letter
- Only lowercase, numbers, hyphens allowed
- Cannot end with hyphen
- Minimum 2 replicas required

**Try it:**
```bash
# This will FAIL (capital letter)
cat <<EOF | npm run cli -- apply -f -
apiVersion: apps/v1
kind: Deployment
metadata:
  name: MyApp
  namespace: default
spec:
  replicas: 3
  selector:
    matchLabels:
      app: myapp
  template:
    metadata:
      labels:
        app: myapp
    spec:
      containers:
        - name: app
          image: nginx:1.21
EOF
```

### 4. Auto-scale Deployments (Mutating)

**File**: `autoscale-deployment.js`

```bash
npm run cli -- hook:create examples/hooks/autoscale-deployment.js \
  --name autoscale-deployment \
  --resource Deployment \
  --phase pre-create \
  --type mutating \
  --description "Auto-adjust replicas based on namespace"
```

**What it does:**
- Production: min 5 replicas
- Staging: min 3 replicas
- Development: min 1 replica
- Automatically adjusts if too low

**Try it:**
```bash
# Create deployment with 1 replica in production
cat <<EOF | npm run cli -- apply -f -
apiVersion: apps/v1
kind: Deployment
metadata:
  name: my-app
  namespace: production  # Will auto-scale to 5!
spec:
  replicas: 1
  selector:
    matchLabels:
      app: myapp
  template:
    metadata:
      labels:
        app: myapp
    spec:
      containers:
        - name: app
          image: nginx:1.21
EOF

# Check - it will have 5 replicas!
npm run cli -- get deployment my-app -n production -o json | jq '.spec.replicas'
```

### 5. Chaos Testing - Random Failures

**File**: `chaos-pod-failures.js`

```bash
npm run cli -- hook:create examples/hooks/chaos-pod-failures.js \
  --name chaos-pod-failures \
  --resource Pod \
  --phase pre-create \
  --type validating \
  --description "Randomly fail pod creation (20% chance)"
```

**What it does:**
- 20% chance of rejecting pod creation
- Simulates various K8s errors:
  - ImagePullBackOff
  - CrashLoopBackOff
  - ResourceQuota exceeded
  - Node NotReady

**Try it:**
```bash
# Create a deployment - some pods will fail!
npm run cli -- apply -f examples/deployment-cascade.yaml

# Watch logs to see failures
docker-compose logs -f | grep "Chaos Hook"

# Check pods - some won't be created
npm run cli -- get pods -n default
```

### 6. Enforce Resource Limits

**File**: `enforce-resource-limits.js`

```bash
npm run cli -- hook:create examples/hooks/enforce-resource-limits.js \
  --name enforce-resource-limits \
  --resource Pod \
  --phase pre-create \
  --type validating \
  --description "Require resource requests and limits"
```

**What it does:**
- Rejects pods without resource requests
- Rejects pods without resource limits
- Ensures CPU and memory are specified

## Hook Management

```bash
# List all hooks
npm run cli -- hook:list

# Enable a hook
npm run cli -- hook:enable hook-1234567890-abc

# Disable a hook
npm run cli -- hook:disable hook-1234567890-abc

# Delete a hook
npm run cli -- hook:delete hook-1234567890-abc
```

## Combining Hooks

You can have multiple hooks for the same resource and phase. They run in order:
1. All **validating** hooks run first (any rejection stops the process)
2. Then **mutating** hooks run (modifications accumulate)

**Example**: Validate labels, then add annotations

```bash
# Register both hooks
npm run cli -- hook:create examples/hooks/validate-pod-labels.js \
  --name validate-labels --resource Pod --phase pre-create --type validating

npm run cli -- hook:create examples/hooks/add-pod-annotations.js \
  --name add-annotations --resource Pod --phase pre-create --type mutating

# Now pods must have labels AND will get annotations automatically
```

## Real-World Use Cases

1. **Policy Enforcement** - Require security labels, annotations
2. **Cost Management** - Enforce resource limits, prevent large deployments
3. **Naming Standards** - Enforce naming conventions across teams
4. **Auto-configuration** - Add standard annotations, labels automatically
5. **Chaos Engineering** - Randomly inject failures for testing
6. **Environment-specific Rules** - Different rules per namespace
7. **Compliance** - Audit logging, require specific configurations

## Tips

1. **Start simple** - Test hooks individually before combining
2. **Use console.log** - Debug output appears in server logs
3. **Return early** - Reject as soon as you find a problem
4. **Be specific** - Clear error messages help users
5. **Test edge cases** - Missing fields, invalid values
6. **Disable for debugging** - Turn off problematic hooks easily

## Advanced Example: Multi-stage Validation

```javascript
// Complex validation hook
module.exports = function(resource, context) {
  const errors = [];
  const warnings = [];
  
  // Check 1: Labels
  if (!resource.metadata.labels?.app) {
    errors.push('Missing required label: app');
  }
  
  // Check 2: Replicas
  if (resource.spec.replicas > 50) {
    warnings.push('High replica count may impact cluster performance');
  }
  
  // Check 3: Images
  resource.spec.template.spec.containers.forEach(c => {
    if (!c.image.includes(':')) {
      errors.push(`Container ${c.name} must specify image tag`);
    }
    if (c.image.includes(':latest')) {
      warnings.push(`Container ${c.name} uses :latest tag (not recommended)`);
    }
  });
  
  if (errors.length > 0) {
    return {
      allowed: false,
      message: errors.join('; '),
    };
  }
  
  return {
    allowed: true,
    warnings: warnings.length > 0 ? warnings : undefined,
  };
};
```

---

**Hooks give you complete control over resource creation!** 🎉
