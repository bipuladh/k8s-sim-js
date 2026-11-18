# Timing & Delay Control

Control the timing and delays in resource creation to simulate realistic Kubernetes behavior.

## Built-in Delay Configuration

Set these environment variables to add delays:

```bash
# .env file
DELAY_POD_CREATION=1000              # Delay before creating pod (ms)
DELAY_POD_PENDING_TO_RUNNING=2000    # Delay for Pending → Running (ms)
DELAY_DEPLOYMENT_CREATION=500        # Delay for deployment creation
DELAY_DEPLOYMENT_SCALE=1000          # Delay when scaling
DELAY_RESOURCE_CREATION=0            # General resource creation delay
DELAY_RESOURCE_UPDATE=0              # Resource update delay
DELAY_RESOURCE_DELETE=0              # Resource deletion delay

# Random jitter
DELAY_ENABLE_JITTER=true             # Add random variation
DELAY_JITTER_MAX_MS=500              # Max random jitter (ms)
```

## Async Hooks with Delays

Hooks can be **async** and include delays to control the creation flow.

### Example 1: Slow Validation

```javascript
// slow-validation.js
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

module.exports = async function(resource, context) {
  console.log('Starting validation (takes 6 seconds)...');
  
  // External API check (2s)
  await sleep(2000);
  
  // Database lookup (1s)
  await sleep(1000);
  
  // Security scan (3s)
  await sleep(3000);
  
  console.log('Validation complete!');
  return { allowed: true };
};
```

**Register it:**
```bash
npm run cli -- hook:create examples/hooks/slow-validation.js \
  --name slow-validation \
  --resource Pod \
  --phase pre-create \
  --type validating
```

**Result:** Pod creation now takes 6+ seconds!

### Example 2: Gradual Resource Allocation

```javascript
// gradual-allocation.js
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

module.exports = async function(resource, context) {
  console.log('Allocating resources...');
  
  await sleep(1000);  // Reserve CPU
  console.log('CPU reserved');
  
  await sleep(1500);  // Reserve Memory
  console.log('Memory reserved');
  
  await sleep(2000);  // Reserve Storage
  console.log('Storage reserved');
  
  await sleep(1000);  // Configure Network
  console.log('Network configured');
  
  return { allowed: true };
};
```

**Total delay:** 5.5 seconds per pod creation!

### Example 3: Size-Based Delays

Larger pods take longer to create:

```javascript
// size-based-delay.js
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

module.exports = async function(resource, context) {
  const containers = resource.spec.containers || [];
  
  // Calculate total resources
  let totalCPU = 0;
  let totalMemory = 0;
  
  for (const container of containers) {
    if (container.resources?.requests) {
      totalCPU += parseInt(container.resources.requests.cpu) || 0;
      totalMemory += parseInt(container.resources.requests.memory) || 0;
    }
  }
  
  // Delay based on size (100ms per 100m CPU, 100ms per 100Mi RAM)
  const delay = (totalCPU / 100 * 100) + (totalMemory / 100 * 100) + 500;
  
  console.log(`Pod requires ${totalCPU}m CPU, ${totalMemory}Mi RAM - delay: ${delay}ms`);
  await sleep(delay);
  
  return { allowed: true };
};
```

### Example 4: Image Pull Simulation

```javascript
// simulate-image-pull.js
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

module.exports = async function(resource, context) {
  for (const container of resource.spec.containers) {
    console.log(`Pulling image: ${container.image}`);
    
    // Simulate pulling layers
    for (let i = 1; i <= 5; i++) {
      await sleep(800);
      console.log(`  Layer ${i}/5 (${i * 20}%)`);
    }
    
    await sleep(1000);  // Extract
    console.log(`  Extracting...`);
    
    await sleep(500);   // Verify
    console.log(`  ✓ ${container.image} ready`);
  }
  
  return { allowed: true };
};
```

## Complete Example: Realistic Pod Creation

Combine multiple delays for ultra-realistic behavior:

```bash
# Set environment delays
echo "DELAY_POD_CREATION=500" >> .env
echo "DELAY_POD_PENDING_TO_RUNNING=3000" >> .env
echo "DELAY_ENABLE_JITTER=true" >> .env
echo "DELAY_JITTER_MAX_MS=1000" >> .env

# Register hooks with delays
npm run cli -- hook:create examples/hooks/simulate-image-pull.js \
  --name image-pull --resource Pod --phase pre-create --type validating

npm run cli -- hook:create examples/hooks/gradual-allocation.js \
  --name allocate --resource Pod --phase pre-create --type mutating

# Restart server to apply env vars
./scripts/compose.sh restart

# Create deployment
npm run cli -- apply -f examples/deployment-cascade.yaml

# Watch the timing!
./scripts/compose.sh logs -f
```

**What happens:**
1. Controller decides to create pod (0s)
2. `DELAY_POD_CREATION` = 500ms wait
3. Image pull simulation = ~5s
4. Resource allocation = ~5.5s
5. Hooks complete, pod created in "Pending" state
6. `DELAY_POD_PENDING_TO_RUNNING` = 3s wait
7. Pod transitions to "Running"

**Total time: ~14 seconds per pod!**

## Conditional Delays

Create hooks that delay based on conditions:

```javascript
module.exports = async function(resource, context) {
  const namespace = context.namespace;
  
  // Production takes longer
  if (namespace === 'production') {
    console.log('Production deployment - extra validation...');
    await sleep(10000);  // 10 second delay
  } else if (namespace === 'staging') {
    await sleep(3000);   // 3 second delay
  } else {
    await sleep(500);    // 500ms delay for dev
  }
  
  return { allowed: true };
};
```

## Simulating Failures with Delays

```javascript
module.exports = async function(resource, context) {
  console.log('Starting validation...');
  await sleep(5000);  // 5 seconds
  
  // After delay, randomly fail
  if (Math.random() < 0.3) {
    return {
      allowed: false,
      message: 'Validation failed after 5 seconds',
    };
  }
  
  return { allowed: true };
};
```

**Result:** Users wait 5 seconds before seeing the error!

## Multi-Stage Creation Flow

Simulate complex multi-stage creation:

```javascript
module.exports = async function(resource, context) {
  const stages = [
    { name: 'Validate', duration: 1000 },
    { name: 'Reserve IP', duration: 2000 },
    { name: 'Create Volume', duration: 3000 },
    { name: 'Attach Network', duration: 1500 },
    { name: 'Configure Security', duration: 2500 },
  ];
  
  console.log(`[Multi-stage] Creating ${resource.metadata.name}`);
  
  for (const stage of stages) {
    console.log(`[Multi-stage]   - ${stage.name}...`);
    await sleep(stage.duration);
    console.log(`[Multi-stage]   ✓ ${stage.name} complete`);
  }
  
  console.log(`[Multi-stage] ✓ All stages complete (10s)`);
  return { allowed: true };
};
```

## Tips

1. **Use console.log** - Track progress in server logs
2. **Combine with jitter** - Make delays more realistic
3. **Test incrementally** - Start with small delays
4. **Watch logs** - `./scripts/compose.sh logs -f`
5. **Profile timing** - Measure end-to-end creation time

## Configuration Reference

| Env Variable | Default | Description |
|--------------|---------|-------------|
| `DELAY_POD_CREATION` | 1000 | Delay before creating pod (ms) |
| `DELAY_POD_PENDING_TO_RUNNING` | 2000 | Pending → Running transition (ms) |
| `DELAY_DEPLOYMENT_CREATION` | 500 | Deployment creation delay (ms) |
| `DELAY_DEPLOYMENT_SCALE` | 1000 | Scaling operation delay (ms) |
| `DELAY_RESOURCE_CREATION` | 0 | General creation delay (ms) |
| `DELAY_RESOURCE_UPDATE` | 0 | Update operation delay (ms) |
| `DELAY_RESOURCE_DELETE` | 0 | Deletion delay (ms) |
| `DELAY_ENABLE_JITTER` | false | Add random variation |
| `DELAY_JITTER_MAX_MS` | 500 | Max random jitter (ms) |

---

**Now you have full control over creation timing!** 🕐
