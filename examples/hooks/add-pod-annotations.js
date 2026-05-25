// Example Mutating Hook - Add standard annotations to pods
// This hook automatically adds required annotations to all pods

module.exports = function(resource, context) {
  // Ensure annotations exist
  if (!resource.metadata.annotations) {
    resource.metadata.annotations = {};
  }
  
  // Add standard annotations
  resource.metadata.annotations['created-by'] = 'mock-k8s-api-server';
  resource.metadata.annotations['creation-timestamp'] = new Date().toISOString();
  
  // Add namespace annotation
  if (resource.metadata.namespace) {
    resource.metadata.annotations['namespace'] = resource.metadata.namespace;
  }
  
  // Add a unique instance ID
  resource.metadata.annotations['instance-id'] = `pod-${Date.now()}`;
  
  console.log(`[Mutating Hook] Added annotations to ${resource.metadata.name}`);
  
  return {
    allowed: true,
    modifiedResource: resource,
  };
};
