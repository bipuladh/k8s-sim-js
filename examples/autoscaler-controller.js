// Example controller for managing application replicas
// This simulates scaling based on a custom metric

module.exports = {
  name: 'autoscaler-controller',
  apiVersion: 'autoscaling.example.com/v1',
  kind: 'AutoScaler',
  interval: 10000, // Run every 10 seconds

  async handler(resources, dataService) {
    console.log(`[AutoScaler Controller] Processing ${resources.length} autoscaler(s)`);

    for (const scaler of resources) {
      if (!scaler.spec || !scaler.spec.targetRef) {
        continue;
      }

      // Get current replica count
      const currentReplicas = scaler.status?.currentReplicas || scaler.spec.minReplicas || 1;
      const minReplicas = scaler.spec.minReplicas || 1;
      const maxReplicas = scaler.spec.maxReplicas || 10;

      // Simulate metric-based decision (random for demo)
      const shouldScale = Math.random() > 0.5;
      let desiredReplicas = currentReplicas;

      if (shouldScale && currentReplicas < maxReplicas) {
        desiredReplicas = Math.min(currentReplicas + 1, maxReplicas);
        console.log(`  - ${scaler.metadata.name}: scaling up ${currentReplicas} -> ${desiredReplicas}`);
      } else if (!shouldScale && currentReplicas > minReplicas) {
        desiredReplicas = Math.max(currentReplicas - 1, minReplicas);
        console.log(`  - ${scaler.metadata.name}: scaling down ${currentReplicas} -> ${desiredReplicas}`);
      } else {
        console.log(`  - ${scaler.metadata.name}: no scaling needed (${currentReplicas} replicas)`);
      }

      // Update status
      if (!scaler.status) {
        scaler.status = {};
      }
      scaler.status.currentReplicas = desiredReplicas;
      scaler.status.lastScaleTime = new Date().toISOString();

      dataService.upsertResource(scaler);

      // TODO: In a real controller, you would update the target deployment's replicas
    }
  },
};
