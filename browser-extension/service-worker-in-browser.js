/**
 * In-Browser Service Worker
 * Handles all requests without needing external server
 * Uses content script for fetch interception (Manifest V3 compatible)
 */

import db from './storage/db.js';
import api from './api/k8s-api.js';

const IN_BROWSER_MODE = true;
let isInitialized = false;

// Watch management
const activeWatches = new Map();
let watchIdCounter = 0;

// Learning mode management
let learningMode = false;
let learnedPatterns = [];
const MAX_PATTERNS = 500;

// Make available globally for debugging
globalThis.db = db;
globalThis.api = api;
globalThis.isInitialized = isInitialized;
globalThis.activeWatches = activeWatches;
globalThis.learningMode = learningMode;
globalThis.learnedPatterns = learnedPatterns;

console.log('[K8s Mock] Service worker loaded');
console.log('[K8s Mock] DB module:', !!db);
console.log('[K8s Mock] API module:', !!api);

// Initialize on install
chrome.runtime.onInstalled.addListener(async () => {
  console.log('[K8s Mock] Extension installed - In-Browser Mode');
  
  // Load or create initial data
  const { hasData, learningMode: savedLearningMode, learnedPatterns: savedPatterns } = await chrome.storage.local.get(['hasData', 'learningMode', 'learnedPatterns']);
  
  // Load learning mode state
  if (savedLearningMode !== undefined) {
    learningMode = savedLearningMode;
    globalThis.learningMode = learningMode;
    console.log('[K8s Mock] Learning mode loaded:', learningMode);
  }
  
  // Load learned patterns
  if (savedPatterns) {
    learnedPatterns = savedPatterns;
    globalThis.learnedPatterns = learnedPatterns;
    console.log('[K8s Mock] Loaded', learnedPatterns.length, 'learned patterns');
  }
  
  if (!hasData) {
    await initializeDefaultData();
  }
  
  isInitialized = true;
  globalThis.isInitialized = true;
});

// Handle messages from content script and dashboard
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'handleK8sRequest') {
    // Check if API and DB are available
    if (!api || !db) {
      console.error('[K8s Mock] Modules not loaded');
      sendResponse({
        status: 503,
        statusText: 'Service Unavailable',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          error: 'Modules not loaded. Please reload the extension.' 
        })
      });
      return true;
    }
    
    // Handle K8s API request
    handleK8sRequest(request.url, request.method, request.body)
      .then(response => {
        console.log(`[K8s Mock] ${request.method} ${new URL(request.url).pathname} -> ${response.status}`);
        sendResponse(response);
      })
      .catch(error => {
        console.error('[K8s Mock] Error handling request:', error);
        console.error('[K8s Mock] Error stack:', error.stack);
        sendResponse({
          status: 500,
          statusText: 'Internal Server Error',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            error: error.message,
            stack: error.stack 
          })
        });
      });
    
    // Return true to indicate async response
    return true;
  }
  
  if (request.type === 'handleK8sWatch') {
    // Handle WebSocket watch request
    handleK8sWatch(request.url, request.resourceVersion, sender.tab?.id)
      .then(response => {
        sendResponse(response);
      })
      .catch(error => {
        console.error('[K8s Mock] Error handling watch:', error);
        sendResponse({
          success: false,
          error: error.message
        });
      });
    return true;
  }
  
  if (request.type === 'getWatchUpdate') {
    // Get periodic watch update
    getWatchUpdate(request.watchId)
      .then(response => {
        sendResponse(response);
      })
      .catch(error => {
        console.error('[K8s Mock] Error getting watch update:', error);
        sendResponse({ event: null });
      });
    return true;
  }
  
  if (request.type === 'closeWatch') {
    // Close watch
    closeWatch(request.url);
    sendResponse({ success: true });
    return true;
  }
  
  if (request.type === 'checkDashboard') {
    // Check if dashboard is available
    sendResponse({ available: true });
    return true;
  }
  
  if (request.type === 'getLearningMode') {
    // Get learning mode state
    sendResponse({ enabled: learningMode });
    return true;
  }
  
  if (request.type === 'setLearningMode') {
    // Set learning mode state
    learningMode = request.enabled;
    globalThis.learningMode = learningMode;
    
    // Save to storage
    chrome.storage.local.set({ learningMode }, () => {
      console.log('[K8s Mock] Learning mode set to:', learningMode);
      sendResponse({ success: true, enabled: learningMode });
    });
    return true;
  }
  
  if (request.type === 'getLearnedPatterns') {
    // Get learned patterns
    sendResponse({ patterns: learnedPatterns });
    return true;
  }
  
  if (request.type === 'clearLearnedPatterns') {
    // Clear learned patterns
    learnedPatterns = [];
    globalThis.learnedPatterns = [];
    chrome.storage.local.set({ learnedPatterns: [] }, () => {
      console.log('[K8s Mock] Learned patterns cleared');
      sendResponse({ success: true });
    });
    return true;
  }
  
  if (request.type === 'exportLearnedPatterns') {
    // Export learned patterns
    const exportData = {
      exportedAt: new Date().toISOString(),
      totalPatterns: learnedPatterns.length,
      patterns: learnedPatterns
    };
    sendResponse({ success: true, data: exportData });
    return true;
  }
  
  if (request.type === 'addLearnedPattern') {
    // Add a learned pattern
    const pattern = {
      id: `pattern-${Date.now()}-${Math.random()}`,
      timestamp: new Date().toISOString(),
      method: request.pattern.method,
      url: request.pattern.url,
      path: request.pattern.path,
      queryParams: request.pattern.queryParams || {},
      responseStatus: request.pattern.responseStatus,
      responseType: request.pattern.responseType,
      responseBody: request.pattern.responseBody,
      responseHeaders: request.pattern.responseHeaders || {},
      tabUrl: request.pattern.tabUrl || 'Unknown'
    };
    
    learnedPatterns.push(pattern);
    globalThis.learnedPatterns = learnedPatterns;
    
    // Keep only last MAX_PATTERNS
    if (learnedPatterns.length > MAX_PATTERNS) {
      learnedPatterns = learnedPatterns.slice(-MAX_PATTERNS);
      globalThis.learnedPatterns = learnedPatterns;
    }
    
    // Save to storage (debounced)
    chrome.storage.local.set({ learnedPatterns }, () => {
      console.log('[K8s Mock] Pattern learned:', pattern.method, pattern.path);
    });
    
    sendResponse({ success: true });
    return true;
  }
});

async function handleK8sRequest(url, method, body) {
  try {
    // If learning mode is active, forward to real API (passthrough)
    if (learningMode) {
      console.log('[K8s Mock] Learning mode active - forwarding to real API:', method, url);
      
      try {
        // Make request to the original URL (this will hit the real K8s API)
        const fetchOptions = {
          method: method,
          headers: {
            'Content-Type': 'application/json'
          }
        };
        
        if (body) {
          fetchOptions.body = typeof body === 'string' ? body : JSON.stringify(body);
        }
        
        const response = await fetch(url, fetchOptions);
        const responseBody = await response.text();
        
        // Try to parse as JSON
        let parsedBody;
        let responseType = 'text';
        try {
          parsedBody = JSON.parse(responseBody);
          responseType = 'json';
        } catch {
          parsedBody = responseBody;
        }
        
        // Extract path and query params
        const urlObj = new URL(url);
        const queryParams = {};
        urlObj.searchParams.forEach((value, key) => {
          queryParams[key] = value;
        });
        
        // Store the learned pattern
        const pattern = {
          method: method,
          url: url,
          path: urlObj.pathname,
          queryParams: queryParams,
          responseStatus: response.status,
          responseType: responseType,
          responseBody: parsedBody,
          responseHeaders: Object.fromEntries(response.headers.entries()),
          tabUrl: url
        };
        
        // Add to learned patterns asynchronously
        chrome.runtime.sendMessage({ 
          type: 'addLearnedPattern', 
          pattern: pattern 
        }).catch(err => console.warn('[K8s Mock] Failed to store pattern:', err));
        
        console.log('[K8s Mock] Learned pattern:', method, urlObj.pathname, '->', response.status);
        
        return {
          status: response.status,
          statusText: response.statusText || 'OK',
          headers: Object.fromEntries(response.headers.entries()),
          body: responseBody
        };
      } catch (error) {
        console.error('[K8s Mock] Error forwarding request in learning mode:', error);
        // Fall back to mock API on error
        console.log('[K8s Mock] Falling back to mock API');
      }
    }
    
    // Normal mode - use mock API
    // Parse body if it's a string
    let parsedBody = body;
    if (typeof body === 'string' && body) {
      try {
        parsedBody = JSON.parse(body);
      } catch {
        parsedBody = body;
      }
    }

    // Handle request using in-browser API
    const response = await api.handleRequest(method, url, parsedBody);

    return {
      status: response.status,
      statusText: response.status === 200 ? 'OK' : 'Error',
      headers: response.headers,
      body: response.body
    };
  } catch (error) {
    console.error('[K8s Mock] Error in handleK8sRequest:', error);
    throw error;
  }
}

async function handleK8sWatch(url, resourceVersion, tabId) {
  try {
    console.log(`[K8s Mock] Setting up watch for: ${url}`);
    
    // Parse URL to extract resource type and namespace
    const urlObj = new URL(url);
    const pathParts = urlObj.pathname.split('/').filter(Boolean);
    
    // Extract resource info from path
    // Example: /api/kubernetes/api/v1/pods?watch=true
    // or: /api/kubernetes/api/v1/namespaces/default/pods?watch=true
    let resourceType = null;
    let namespace = null;
    let resourceName = null;
    
    // Find the API path after /api/kubernetes/
    const kubernetesIndex = pathParts.indexOf('kubernetes');
    if (kubernetesIndex !== -1) {
      const apiPath = pathParts.slice(kubernetesIndex + 1);
      
      // Parse the Kubernetes API path
      if (apiPath.includes('namespaces')) {
        const nsIndex = apiPath.indexOf('namespaces');
        namespace = apiPath[nsIndex + 1];
        resourceType = apiPath[nsIndex + 2];
        resourceName = apiPath[nsIndex + 3];
      } else {
        // Cluster-scoped or all namespaces
        resourceType = apiPath[apiPath.length - 1];
      }
    } else {
      // Direct API path
      if (pathParts.includes('namespaces')) {
        const nsIndex = pathParts.indexOf('namespaces');
        namespace = pathParts[nsIndex + 1];
        resourceType = pathParts[nsIndex + 2];
        resourceName = pathParts[nsIndex + 3];
      } else {
        resourceType = pathParts[pathParts.length - 1];
      }
    }
    
    // Generate watch ID
    const watchId = `watch-${++watchIdCounter}`;
    
    // Get initial resources
    const initialItems = await getResourcesForWatch(resourceType, namespace, resourceName);
    
    // Store watch info
    activeWatches.set(watchId, {
      url,
      resourceType,
      namespace,
      resourceName,
      resourceVersion,
      tabId,
      startTime: Date.now(),
      lastUpdate: Date.now()
    });
    
    console.log(`[K8s Mock] Watch ${watchId} created for ${resourceType} (namespace: ${namespace || 'all'})`);
    
    return {
      success: true,
      watchId,
      initialItems
    };
  } catch (error) {
    console.error('[K8s Mock] Error setting up watch:', error);
    throw error;
  }
}

async function getResourcesForWatch(resourceType, namespace, resourceName) {
  try {
    // Map resource type to store name
    const storeName = getStoreNameFromResourceType(resourceType);
    
    if (!storeName) {
      console.warn(`[K8s Mock] Unknown resource type: ${resourceType}`);
      return [];
    }
    
    // Get resources from database
    let items;
    if (resourceName) {
      // Single resource
      const item = await db.getByName(storeName, resourceName, namespace);
      items = item ? [item] : [];
    } else if (namespace) {
      // Namespaced resources
      items = await db.list(storeName, namespace);
    } else {
      // All namespaces
      items = await db.list(storeName);
    }
    
    return items || [];
  } catch (error) {
    console.error('[K8s Mock] Error getting resources for watch:', error);
    return [];
  }
}

async function getWatchUpdate(watchId) {
  try {
    const watch = activeWatches.get(watchId);
    if (!watch) {
      return { event: null };
    }
    
    // Get current resources
    const items = await getResourcesForWatch(
      watch.resourceType,
      watch.namespace,
      watch.resourceName
    );
    
    // For now, randomly send updates for demo purposes
    if (items.length > 0 && Math.random() > 0.7) {
      const randomItem = items[Math.floor(Math.random() * items.length)];
      
      // Randomly choose event type
      const eventTypes = ['MODIFIED', 'MODIFIED', 'MODIFIED', 'DELETED', 'ADDED'];
      const eventType = eventTypes[Math.floor(Math.random() * eventTypes.length)];
      
      // Update last update time
      watch.lastUpdate = Date.now();
      
      return {
        event: {
          type: eventType,
          object: randomItem
        }
      };
    }
    
    return { event: null };
  } catch (error) {
    console.error('[K8s Mock] Error getting watch update:', error);
    return { event: null };
  }
}

function closeWatch(url) {
  // Find and remove watch by URL
  for (const [watchId, watch] of activeWatches.entries()) {
    if (watch.url === url) {
      activeWatches.delete(watchId);
      console.log(`[K8s Mock] Watch ${watchId} closed`);
      break;
    }
  }
}

function getStoreNameFromResourceType(resourceType) {
  const mapping = {
    'pods': 'pods',
    'pod': 'pods',
    'nodes': 'nodes',
    'node': 'nodes',
    'deployments': 'deployments',
    'deployment': 'deployments',
    'services': 'services',
    'service': 'services',
    'namespaces': 'namespaces',
    'namespace': 'namespaces',
    'configmaps': 'configmaps',
    'configmap': 'configmaps',
    'secrets': 'secrets',
    'secret': 'secrets',
    'replicasets': 'replicasets',
    'replicaset': 'replicasets',
    'statefulsets': 'statefulsets',
    'statefulset': 'statefulsets',
    'daemonsets': 'daemonsets',
    'daemonset': 'daemonsets',
    'jobs': 'jobs',
    'job': 'jobs',
    'cronjobs': 'cronjobs',
    'cronjob': 'cronjobs',
    'persistentvolumes': 'persistentvolumes',
    'persistentvolume': 'persistentvolumes',
    'persistentvolumeclaims': 'persistentvolumeclaims',
    'persistentvolumeclaim': 'persistentvolumeclaims'
  };
  
  return mapping[resourceType] || null;
}

// Initialize default data
async function initializeDefaultData() {
  console.log('[K8s Mock] Initializing default data...');

  // Wait for DB to initialize
  await new Promise(resolve => setTimeout(resolve, 1000));

  // Create default namespace
  await db.create('namespaces', {
    apiVersion: 'v1',
    kind: 'Namespace',
    metadata: {
      name: 'default',
    },
    status: {
      phase: 'Active',
    },
  });

  await db.create('namespaces', {
    apiVersion: 'v1',
    kind: 'Namespace',
    metadata: {
      name: 'kube-system',
    },
    status: {
      phase: 'Active',
    },
  });

  // Create sample node
  await db.create('nodes', {
    apiVersion: 'v1',
    kind: 'Node',
    metadata: {
      name: 'mock-node-1',
      labels: {
        'kubernetes.io/hostname': 'mock-node-1',
      },
    },
    spec: {},
    status: {
      capacity: {
        cpu: '4',
        memory: '8Gi',
        pods: '110',
      },
      allocatable: {
        cpu: '4',
        memory: '8Gi',
        pods: '110',
      },
      conditions: [
        {
          type: 'Ready',
          status: 'True',
          lastHeartbeatTime: new Date().toISOString(),
        },
      ],
      nodeInfo: {
        kubeletVersion: 'v1.28.0',
        osImage: 'Mock OS',
        architecture: 'amd64',
      },
    },
  });

  // Create sample deployment
  await db.create('deployments', {
    apiVersion: 'apps/v1',
    kind: 'Deployment',
    metadata: {
      name: 'nginx-deployment',
      namespace: 'default',
    },
    spec: {
      replicas: 3,
      selector: {
        matchLabels: {
          app: 'nginx',
        },
      },
      template: {
        metadata: {
          labels: {
            app: 'nginx',
          },
        },
        spec: {
          containers: [
            {
              name: 'nginx',
              image: 'nginx:latest',
              ports: [
                {
                  containerPort: 80,
                  protocol: 'TCP',
                },
              ],
            },
          ],
        },
      },
    },
    status: {
      replicas: 3,
      readyReplicas: 3,
      availableReplicas: 3,
      updatedReplicas: 3,
    },
  });

  // Create sample pods
  for (let i = 0; i < 3; i++) {
    await db.create('pods', {
      apiVersion: 'v1',
      kind: 'Pod',
      metadata: {
        name: `nginx-deployment-${i}`,
        namespace: 'default',
        labels: {
          app: 'nginx',
        },
      },
      spec: {
        containers: [
          {
            name: 'nginx',
            image: 'nginx:latest',
            ports: [
              {
                containerPort: 80,
                protocol: 'TCP',
              },
            ],
          },
        ],
        nodeName: 'mock-node-1',
      },
      status: {
        phase: 'Running',
        podIP: `10.244.0.${i + 10}`,
        startTime: new Date().toISOString(),
        conditions: [
          {
            type: 'Ready',
            status: 'True',
          },
        ],
      },
    });
  }

  await chrome.storage.local.set({ hasData: true });
  console.log('[K8s Mock] Default data initialized');
}

// Handle messages from popup/options
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'getStatus') {
    sendResponse({
      inBrowserMode: IN_BROWSER_MODE,
      enabled: true,
    });
  } else if (request.action === 'checkDashboard') {
    // Check if dashboard.html exists in dist/
    fetch(chrome.runtime.getURL('dist/dashboard.html'))
      .then(() => sendResponse({ exists: true }))
      .catch(() => sendResponse({ exists: false }));
    return true;
  } else if (request.action === 'exportState') {
    exportState().then(sendResponse);
    return true;
  } else if (request.action === 'importState') {
    importState(request.state).then(() => sendResponse({ success: true }));
    return true;
  } else if (request.action === 'resetData') {
    resetData().then(() => sendResponse({ success: true }));
    return true;
  }
});

async function exportState() {
  const state = await db.exportState();
  return { state };
}

async function importState(state) {
  await db.importState(state);
}

async function resetData() {
  await db.clearAll();
  await initializeDefaultData();
}

// Optional: Make clicking extension icon open dashboard directly
// Uncomment this to skip the popup and open dashboard on icon click
/*
chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({
    url: chrome.runtime.getURL('dist/dashboard.html')
  });
});
*/

console.log('[K8s Mock] Service worker loaded - In-Browser Mode Active');
