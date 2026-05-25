// Example Mutating Hook - Auto-scale deployments based on namespace
// Automatically adjusts replica count based on environment

module.exports = function(resource, context) {
  const namespace = resource.metadata.namespace;
  const originalReplicas = resource.spec.replicas;
  
  // Environment-specific scaling
  const scalingRules = {
    'production': 5,      // Min 5 replicas in production
    'staging': 3,         // Min 3 in staging
    'development': 1,     // Min 1 in dev
  };
  
  const minReplicas = scalingRules[namespace] || 2;
  
  if (resource.spec.replicas < minReplicas) {
    resource.spec.replicas = minReplicas;
    console.log(`[Auto-scale Hook] Scaled ${resource.metadata.name} from ${originalReplicas} to ${minReplicas} replicas (${namespace} environment)`);
    
    return {
      allowed: true,
      modifiedResource: resource,
      warnings: [`Automatically scaled from ${originalReplicas} to ${minReplicas} replicas for ${namespace} environment`],
    };
  }
  
  return {
    allowed: true,
    modifiedResource: resource,
  };
};
