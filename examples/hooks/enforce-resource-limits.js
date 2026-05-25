// Example Hook - Enforce resource limits
// Rejects pods without proper resource requests/limits

module.exports = function(resource, context) {
  const containers = resource.spec.containers || [];
  
  for (const container of containers) {
    if (!container.resources) {
      return {
        allowed: false,
        message: `Container "${container.name}" must specify resource requests and limits`,
      };
    }
    
    if (!container.resources.requests || !container.resources.limits) {
      return {
        allowed: false,
        message: `Container "${container.name}" must have both requests and limits`,
      };
    }
    
    // Check CPU limits
    const cpuLimit = container.resources.limits.cpu;
    if (!cpuLimit) {
      return {
        allowed: false,
        message: `Container "${container.name}" must specify CPU limit`,
      };
    }
    
    // Check memory limits
    const memLimit = container.resources.limits.memory;
    if (!memLimit) {
      return {
        allowed: false,
        message: `Container "${container.name}" must specify memory limit`,
      };
    }
  }
  
  return { allowed: true };
};
