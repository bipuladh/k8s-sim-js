// Example Hook with Async Delays - Simulate slow validation
// This demonstrates how to add delays in the creation flow

// Helper function for delays
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

module.exports = async function(resource, context) {
  const podName = resource.metadata.name;
  
  console.log(`[Slow Validation] Starting validation for ${podName}...`);
  
  // Simulate checking with external API (2 seconds)
  await sleep(2000);
  console.log(`[Slow Validation] External API check complete for ${podName}`);
  
  // Simulate database lookup (1 second)
  await sleep(1000);
  console.log(`[Slow Validation] Database check complete for ${podName}`);
  
  // Simulate security scan (3 seconds)
  await sleep(3000);
  console.log(`[Slow Validation] Security scan complete for ${podName}`);
  
  console.log(`[Slow Validation] ✓ All checks passed for ${podName} (took 6 seconds)`);
  
  return {
    allowed: true,
    warnings: ['Pod creation took 6 seconds due to validation checks'],
  };
};
