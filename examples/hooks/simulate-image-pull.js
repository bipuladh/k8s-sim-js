// Example Hook - Progressive Image Pull Simulation
// Simulates container image pull with progress updates

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

module.exports = async function(resource, context) {
  const podName = resource.metadata.name;
  const containers = resource.spec.containers || [];
  
  for (const container of containers) {
    const image = container.image;
    console.log(`[Image Pull] Pulling ${image} for ${podName}...`);
    
    // Simulate pulling layers
    const layers = 5;
    for (let i = 1; i <= layers; i++) {
      await sleep(800); // 800ms per layer
      const progress = Math.floor((i / layers) * 100);
      console.log(`[Image Pull] ${image}: Layer ${i}/${layers} (${progress}%)`);
    }
    
    // Extract and verify
    await sleep(1000);
    console.log(`[Image Pull] ${image}: Extracting...`);
    
    await sleep(500);
    console.log(`[Image Pull] ✓ ${image} pulled successfully`);
  }
  
  const totalTime = containers.length * 5.3; // 5.3s per container
  
  return {
    allowed: true,
    warnings: [`Image pull took ${totalTime.toFixed(1)}s for ${containers.length} container(s)`],
  };
};
