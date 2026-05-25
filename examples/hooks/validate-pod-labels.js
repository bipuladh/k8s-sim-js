// Example Validating Hook - Reject pods without required labels
// This hook validates that all pods have required labels

module.exports = function(resource, context) {
  const requiredLabels = ['app', 'env'];
  const labels = resource.metadata.labels || {};
  
  const missingLabels = requiredLabels.filter(label => !labels[label]);
  
  if (missingLabels.length > 0) {
    return {
      allowed: false,
      message: `Pod must have required labels: ${missingLabels.join(', ')}`,
    };
  }
  
  // Check env label value
  const validEnvs = ['dev', 'staging', 'production'];
  if (labels.env && !validEnvs.includes(labels.env)) {
    return {
      allowed: false,
      message: `Invalid env label. Must be one of: ${validEnvs.join(', ')}`,
    };
  }
  
  return {
    allowed: true,
    warnings: labels.env === 'production' ? ['Creating pod in production namespace'] : undefined,
  };
};
