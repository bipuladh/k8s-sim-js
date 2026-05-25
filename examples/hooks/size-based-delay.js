// Example Hook - Conditional Delays Based on Resource Size
// Larger pods take longer to create

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

module.exports = async function(resource, context) {
  const podName = resource.metadata.name;
  const containers = resource.spec.containers || [];
  
  // Calculate "size" based on resource requests
  let totalCPU = 0;
  let totalMemory = 0;
  
  for (const container of containers) {
    if (container.resources?.requests) {
      const cpu = container.resources.requests.cpu || '0';
      const memory = container.resources.requests.memory || '0';
      
      // Simple parsing (not perfect, but good enough for demo)
      totalCPU += parseInt(cpu) || 0;
      totalMemory += parseInt(memory) || 0;
    }
  }
  
  // Calculate delay based on resources (100ms per 100m CPU, 100ms per 100Mi memory)
  const cpuDelay = Math.floor(totalCPU / 100) * 100;
  const memoryDelay = Math.floor(totalMemory / 100) * 100;
  const totalDelay = cpuDelay + memoryDelay + 500; // Base 500ms delay
  
  console.log(`[Size-based Delay] Pod ${podName} requires ${totalCPU}m CPU, ${totalMemory}Mi memory`);
  console.log(`[Size-based Delay] Applying ${totalDelay}ms delay...`);
  
  await sleep(totalDelay);
  
  console.log(`[Size-based Delay] ✓ Pod ${podName} created after ${totalDelay}ms`);
  
  return {
    allowed: true,
    warnings: [`Large pod took ${totalDelay}ms to create`],
  };
};
