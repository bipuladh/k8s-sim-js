/**
 * Background Script - Local Server Mode
 * Tracks intercepted requests (actual interception done by content script)
 */

const LOCAL_SERVER = 'http://localhost:8444';
const MAX_REQUESTS = 100; // Keep last 100 requests

console.log('[K8s Mock] Background script loaded - Local Server Mode');
console.log('[K8s Mock] Redirecting to:', LOCAL_SERVER);

// Store intercepted requests
let interceptedRequests = [];

// Handle messages from dashboard and content scripts
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'checkServer') {
    // Check if local server is running
    fetch(`${LOCAL_SERVER}/api/admin/status`)
      .then(response => {
        sendResponse({ available: response.ok, url: LOCAL_SERVER });
      })
      .catch(() => {
        sendResponse({ available: false, url: LOCAL_SERVER });
      });
    return true;
  }
  
  if (request.type === 'getInterceptedRequests') {
    // Return intercepted requests
    sendResponse({ 
      requests: interceptedRequests,
      count: interceptedRequests.length 
    });
    return true;
  }
  
  if (request.type === 'clearInterceptedRequests') {
    // Clear stored requests
    interceptedRequests = [];
    sendResponse({ success: true });
    return true;
  }
  
  if (request.type === 'addInterceptPath') {
    chrome.storage.local.get(['interceptPaths'], (result) => {
      const paths = result.interceptPaths || [];
      if (!paths.includes(request.path)) {
        paths.push(request.path);
        chrome.storage.local.set({ interceptPaths: paths });
      }
      sendResponse({ paths });
    });
    return true;
  }

  if (request.type === 'removeInterceptPath') {
    chrome.storage.local.get(['interceptPaths'], (result) => {
      const paths = (result.interceptPaths || []).filter(p => p !== request.path);
      chrome.storage.local.set({ interceptPaths: paths });
      sendResponse({ paths });
    });
    return true;
  }

  if (request.type === 'getInterceptPaths') {
    chrome.storage.local.get(['interceptPaths'], (result) => {
      sendResponse({ paths: result.interceptPaths || [] });
    });
    return true;
  }

  if (request.type === 'trackRequest') {
    // Track request from content script
    const requestInfo = {
      id: `${Date.now()}-${Math.random()}`,
      timestamp: new Date().toISOString(),
      method: request.method,
      url: request.originalUrl,
      redirectUrl: request.rewrittenUrl,
      type: 'fetch',
      tabId: sender.tab?.id || -1,
      tabUrl: sender.tab?.url || 'Unknown',
      tabTitle: sender.tab?.title || 'Unknown',
      frameId: sender.frameId || 0,
      initiator: sender.origin || sender.url,
    };
    
    // Add to beginning of array
    interceptedRequests.unshift(requestInfo);
    
    // Keep only last MAX_REQUESTS
    if (interceptedRequests.length > MAX_REQUESTS) {
      interceptedRequests = interceptedRequests.slice(0, MAX_REQUESTS);
    }
    
    sendResponse({ success: true });
    return true;
  }
});

console.log('[K8s Mock] Background script ready (content script handles interception)');

