// Example Hook - Gradual Resource Allocation
// Simulates gradual resource allocation like real Kubernetes

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

module.exports = async function(resource, context) {
  const podName = resource.metadata.name;
  
  console.log(`[Resource Allocator] Allocating resources for ${podName}...`);
  
  // Phase 1: Reserve CPU (1 second)
  await sleep(1000);
  console.log(`[Resource Allocator] CPU reserved for ${podName}`);
  
  // Phase 2: Reserve Memory (1.5 seconds)
  await sleep(1500);
  console.log(`[Resource Allocator] Memory reserved for ${podName}`);
  
  // Phase 3: Reserve Storage (2 seconds)
  await sleep(2000);
  console.log(`[Resource Allocator] Storage reserved for ${podName}`);
  
  // Phase 4: Network setup (1 second)
  await sleep(1000);
  console.log(`[Resource Allocator] Network configured for ${podName}`);
  
  // Add metadata about allocation
  if (!resource.metadata.annotations) {
    resource.metadata.annotations = {};
  }
  resource.metadata.annotations['allocation-time'] = '5.5s';
  resource.metadata.annotations['resources-reserved'] = new Date().toISOString();
  
  return {
    allowed: true,
    modifiedResource: resource,
  };
};
