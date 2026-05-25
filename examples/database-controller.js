// Example controller for Database CRD
// This controller updates the status of Database resources every 5 seconds

module.exports = {
  name: 'database-controller',
  apiVersion: 'example.com/v1',
  kind: 'Database',
  interval: 5000, // Run every 5 seconds

  async handler(resources, dataService) {
    console.log(`[Database Controller] Checking ${resources.length} database(s)`);

    for (const db of resources) {
      // Simulate database provisioning
      if (!db.status) {
        db.status = { state: 'pending' };
      }

      if (db.status.state === 'pending') {
        // Transition to provisioning
        db.status.state = 'provisioning';
        db.status.endpoint = '';
        console.log(`  - ${db.metadata.name}: pending -> provisioning`);
      } else if (db.status.state === 'provisioning') {
        // Transition to ready and generate endpoint
        db.status.state = 'ready';
        db.status.endpoint = `${db.spec.engine}://${db.metadata.name}.${db.metadata.namespace}.svc:5432`;
        console.log(`  - ${db.metadata.name}: provisioning -> ready`);
      } else if (db.status.state === 'ready') {
        // Already ready, maybe check health
        console.log(`  - ${db.metadata.name}: healthy`);
      }

      // Update the resource
      dataService.upsertResource(db);
    }
  },
};
