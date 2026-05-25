// Example Validating Hook - Enforce naming conventions
// Rejects deployments that don't follow naming conventions

module.exports = function(resource, context) {
  const name = resource.metadata.name;
  
  // Must start with lowercase letter
  if (!/^[a-z]/.test(name)) {
    return {
      allowed: false,
      message: 'Deployment name must start with a lowercase letter',
    };
  }
  
  // Must only contain lowercase alphanumeric and hyphens
  if (!/^[a-z0-9-]+$/.test(name)) {
    return {
      allowed: false,
      message: 'Deployment name must only contain lowercase letters, numbers, and hyphens',
    };
  }
  
  // Must not end with hyphen
  if (name.endsWith('-')) {
    return {
      allowed: false,
      message: 'Deployment name cannot end with a hyphen',
    };
  }
  
  // Check minimum replicas
  if (resource.spec.replicas < 2) {
    return {
      allowed: false,
      message: 'Deployments must have at least 2 replicas for high availability',
    };
  }
  
  return { allowed: true };
};
