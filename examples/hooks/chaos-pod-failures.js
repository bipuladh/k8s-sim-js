// Example Hook - Simulate random failures for chaos testing
// Randomly rejects pod creation to simulate failures

module.exports = function(resource, context) {
  // 20% chance of failure
  const shouldFail = Math.random() < 0.2;
  
  if (shouldFail) {
    const errors = [
      'Insufficient resources on cluster',
      'ImagePullBackOff: Failed to pull image',
      'CrashLoopBackOff: Container failed to start',
      'Node NotReady: No healthy nodes available',
      'ResourceQuota exceeded',
    ];
    
    const error = errors[Math.floor(Math.random() * errors.length)];
    
    console.log(`[Chaos Hook] Simulating failure for ${resource.metadata.name}: ${error}`);
    
    return {
      allowed: false,
      message: `Simulated failure: ${error}`,
    };
  }
  
  return { allowed: true };
};
