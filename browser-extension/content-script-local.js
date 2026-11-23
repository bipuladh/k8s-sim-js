// Content script running in MAIN world (page context)
(function() {
  const LOCAL_SERVER = 'http://localhost:8444';
  let interceptPaths = [];

  // Receive intercept list from ISOLATED world content script
  window.addEventListener('k8s-mock-intercept-paths', (event) => {
    interceptPaths = event.detail.paths || [];
    console.log('[K8s Mock] Intercept list updated:', interceptPaths.length, 'paths');
  });

  const originalFetch = window.fetch;

  window.fetch = async function(...args) {
    const [resource, config] = args;
    const url = typeof resource === 'string' ? resource : resource.url;
    const method = config?.method || 'GET';

    if (shouldIntercept(url)) {
      try {
        const rewrittenUrl = rewriteUrl(url);
        console.log('[K8s Mock] Rewriting:', url, '->', rewrittenUrl);

        window.dispatchEvent(new CustomEvent('k8s-mock-request', {
          detail: { originalUrl: url, rewrittenUrl, method, timestamp: new Date().toISOString() }
        }));

        const newResource = typeof resource === 'string' ? rewrittenUrl : new Request(rewrittenUrl, resource);
        return await originalFetch(newResource, config);
      } catch (error) {
        console.error('[K8s Mock] Error, falling back:', error);
        return originalFetch.apply(this, args);
      }
    }

    return originalFetch.apply(this, args);
  };

  function shouldIntercept(url) {
    if (interceptPaths.length === 0) return false;
    try {
      const urlObj = new URL(url, window.location.origin);
      if (urlObj.hostname === 'localhost' && urlObj.port === '8444') return false;

      let path = urlObj.pathname;
      if (path.startsWith('/api/kubernetes/')) {
        path = path.replace('/api/kubernetes/', '/');
      }

      return interceptPaths.some(p => path === p || path.startsWith(p + '/') || path.startsWith(p + '?'));
    } catch { return false; }
  }

  function rewriteUrl(url) {
    try {
      const urlObj = new URL(url, window.location.origin);
      let targetPath = urlObj.pathname;
      if (targetPath.startsWith('/api/kubernetes/')) {
        targetPath = targetPath.replace('/api/kubernetes/', '/');
      }
      return LOCAL_SERVER + targetPath + urlObj.search + urlObj.hash;
    } catch { return url; }
  }

  console.log('[K8s Mock] Fetch interceptor installed (selective mode)');
})();
