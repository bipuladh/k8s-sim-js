// Background service worker for K8s API Mocker
// Intercepts Kubernetes API requests and redirects to mock server

const DEFAULT_CONFIG = {
  enabled: true,
  mockServerUrl: 'http://localhost:8443',
  interceptPatterns: [
    '*://*/api/*',
    '*://*/apis/*',
    '*://*/api/v1/*',
    '*://*/apis/*/*',
    '*://*/metrics*',        // Prometheus metrics
    '*://*/federate*',       // Prometheus federate
  ],
  excludePatterns: [
    '*://localhost:8443/*',
    '*://127.0.0.1:8443/*'
  ],
  logRequests: true
};

let config = { ...DEFAULT_CONFIG };
let isEnabled = true;

// Load configuration from storage
chrome.storage.sync.get(['config'], (result) => {
  if (result.config) {
    config = { ...DEFAULT_CONFIG, ...result.config };
    isEnabled = config.enabled;
    updateIcon();
  }
});

// Listen for config changes
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === 'sync' && changes.config) {
    config = { ...DEFAULT_CONFIG, ...changes.config.newValue };
    isEnabled = config.enabled;
    updateIcon();
  }
});

// Update extension icon based on state
function updateIcon() {
  const iconPath = isEnabled ? 'icons/icon48.png' : 'icons/icon48-disabled.png';
  chrome.action.setIcon({ path: iconPath });
  chrome.action.setBadgeText({ text: isEnabled ? '' : 'OFF' });
  chrome.action.setBadgeBackgroundColor({ color: '#999' });
}

// Check if URL matches K8s API patterns
function isKubernetesApiUrl(url) {
  if (!isEnabled) return false;
  
  // Check if it's excluded
  for (const pattern of config.excludePatterns) {
    if (matchPattern(url, pattern)) {
      return false;
    }
  }
  
  // Check if it matches intercept patterns
  for (const pattern of config.interceptPatterns) {
    if (matchPattern(url, pattern)) {
      // Additional check: URL should contain /api/, /apis/, /metrics, or /federate
      return url.includes('/api/') || 
             url.includes('/apis/') || 
             url.includes('/metrics') || 
             url.includes('/federate');
    }
  }
  
  return false;
}

// Simple pattern matching
function matchPattern(url, pattern) {
  const regexPattern = pattern
    .replace(/\./g, '\\.')
    .replace(/\*/g, '.*');
  const regex = new RegExp('^' + regexPattern + '$');
  return regex.test(url);
}

// Extract K8s API path from URL
function extractApiPath(url) {
  try {
    const urlObj = new URL(url);
    const path = urlObj.pathname;
    
    // Find /api/, /apis/, /metrics, or /federate in the path
    const apiIndex = path.indexOf('/api/');
    const apisIndex = path.indexOf('/apis/');
    const metricsIndex = path.indexOf('/metrics');
    const federateIndex = path.indexOf('/federate');
    
    if (apiIndex !== -1) {
      return path.substring(apiIndex) + urlObj.search;
    } else if (apisIndex !== -1) {
      return path.substring(apisIndex) + urlObj.search;
    } else if (metricsIndex !== -1) {
      return path.substring(metricsIndex) + urlObj.search;
    } else if (federateIndex !== -1) {
      return path.substring(federateIndex) + urlObj.search;
    }
    
    return path + urlObj.search;
  } catch (e) {
    return '';
  }
}

// Create redirect URL
function createMockUrl(originalUrl) {
  const apiPath = extractApiPath(originalUrl);
  return config.mockServerUrl + apiPath;
}

// Log intercepted request
function logRequest(originalUrl, mockUrl) {
  if (config.logRequests) {
    console.log('[K8s API Mocker] Intercepted:', originalUrl);
    console.log('[K8s API Mocker] Redirected to:', mockUrl);
  }
}

// Setup declarative net request rules
async function setupRedirectRules() {
  if (!isEnabled) {
    // Clear all rules when disabled
    await chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: [1, 2]
    });
    return;
  }

  const rules = [
    {
      id: 1,
      priority: 1,
      action: {
        type: 'redirect',
        redirect: {
          regexSubstitution: config.mockServerUrl + '\\1'
        }
      },
      condition: {
        regexFilter: '^https?://[^/]+(/apis?/.*)',
        resourceTypes: ['xmlhttprequest', 'main_frame', 'sub_frame']
      }
    },
    {
      id: 2,
      priority: 1,
      action: {
        type: 'redirect',
        redirect: {
          regexSubstitution: config.mockServerUrl + '\\1'
        }
      },
      condition: {
        regexFilter: '^https?://[^/]+(/(?:metrics|federate).*)',
        resourceTypes: ['xmlhttprequest', 'main_frame', 'sub_frame']
      }
    }
  ];

  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: [1, 2],
    addRules: rules
  });
}

// Alternative: Use webRequest API (requires different permissions)
// This approach gives us more control but uses older API
chrome.webRequest?.onBeforeRequest.addListener(
  (details) => {
    if (!isEnabled) return;
    
    const url = details.url;
    
    if (isKubernetesApiUrl(url)) {
      const mockUrl = createMockUrl(url);
      logRequest(url, mockUrl);
      
      return { redirectUrl: mockUrl };
    }
  },
  { urls: ['<all_urls>'] },
  ['blocking']
);

// Handle messages from popup/options
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'toggle') {
    isEnabled = !isEnabled;
    config.enabled = isEnabled;
    chrome.storage.sync.set({ config });
    updateIcon();
    setupRedirectRules();
    sendResponse({ enabled: isEnabled });
  } else if (request.action === 'getStatus') {
    sendResponse({ 
      enabled: isEnabled,
      config: config
    });
  } else if (request.action === 'updateConfig') {
    config = { ...config, ...request.config };
    isEnabled = config.enabled;
    chrome.storage.sync.set({ config });
    updateIcon();
    setupRedirectRules();
    sendResponse({ success: true });
  }
  
  return true;
});

// Initialize
updateIcon();
setupRedirectRules();

console.log('[K8s API Mocker] Extension loaded');
