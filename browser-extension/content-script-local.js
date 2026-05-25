// Content script running in MAIN world (page context)
(function() {
  const LOCAL_SERVER = 'http://localhost:8443';
  
  console.log('[K8s Mock] Installing fetch interceptor (MAIN world)...');
  
  // Store original fetch
  const originalFetch = window.fetch;

  // Override fetch
  window.fetch = async function(...args) {
    const [resource, config] = args;
    const url = typeof resource === 'string' ? resource : resource.url;
    const method = config?.method || 'GET';

    console.log('[K8s Mock] Fetch called:', method, url);

    // Check if this is a K8s/monitoring request
    if (isK8sRequest(url)) {
      console.log('[K8s Mock] ✅ Matched K8s request');
      
      try {
        // Rewrite the URL to point to local server
        const rewrittenUrl = rewriteUrl(url);
        console.log('[K8s Mock] Rewriting:', url, '->', rewrittenUrl);

        // Dispatch event for request tracking
        window.dispatchEvent(new CustomEvent('k8s-mock-request', {
          detail: {
            originalUrl: url,
            rewrittenUrl: rewrittenUrl,
            method: method,
            timestamp: new Date().toISOString()
          }
        }));

        // Make the request to the local server
        const newResource = typeof resource === 'string' ? rewrittenUrl : new Request(rewrittenUrl, resource);
        const response = await originalFetch(newResource, config);
        
        console.log('[K8s Mock] ✅ Success!');
        return response;
      } catch (error) {
        console.error('[K8s Mock] Error:', error);
        return originalFetch.apply(this, args);
      }
    }

    console.log('[K8s Mock] ❌ Not K8s, passing through');
    return originalFetch.apply(this, args);
  };

  function isK8sRequest(url) {
    try {
      const urlObj = new URL(url, window.location.origin);
      const path = urlObj.pathname;
      
      // Don't intercept if already going to local server
      if (urlObj.hostname === 'localhost' && urlObj.port === '8443') {
        return false;
      }
      
      return (
        path.includes('/api/kubernetes/') ||
        path.startsWith('/api/v1') ||
        path.startsWith('/apis/') ||
        path.startsWith('/api/proxy/') ||
        path.includes('/metrics') ||
        path.includes('/federate') ||
        path.includes('/prometheus') ||
        path.includes('/alertmanager') ||
        path.includes('/olm') ||
        path.includes('operators.coreos.com')
      );
    } catch (e) {
      return false;
    }
  }

  function rewriteUrl(url) {
    try {
      const urlObj = new URL(url, window.location.origin);
      let targetPath = urlObj.pathname;
      
      // Strip /api/kubernetes/ prefix if present
      if (targetPath.startsWith('/api/kubernetes/')) {
        targetPath = targetPath.replace('/api/kubernetes/', '/');
      }
      
      return LOCAL_SERVER + targetPath + urlObj.search + urlObj.hash;
    } catch (e) {
      console.error('[K8s Mock] Rewrite error:', e);
      return url;
    }
  }

  console.log('[K8s Mock] ✅ Fetch interceptor installed!');
})();

