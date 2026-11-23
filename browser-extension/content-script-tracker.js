// Content script running in ISOLATED world to forward tracking data
(function() {
  // Push intercept paths from chrome.storage into MAIN world
  function pushInterceptPaths() {
    chrome.storage.local.get(['interceptPaths'], (result) => {
      const paths = result.interceptPaths || [];
      window.dispatchEvent(new CustomEvent('k8s-mock-intercept-paths', {
        detail: { paths }
      }));
    });
  }

  pushInterceptPaths();

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.interceptPaths) {
      window.dispatchEvent(new CustomEvent('k8s-mock-intercept-paths', {
        detail: { paths: changes.interceptPaths.newValue || [] }
      }));
    }
  });

  // Forward request tracking events to background
  window.addEventListener('k8s-mock-request', (event) => {
    chrome.runtime.sendMessage({
      type: 'trackRequest',
      originalUrl: event.detail.originalUrl,
      rewrittenUrl: event.detail.rewrittenUrl,
      method: event.detail.method
    }, () => {
      if (chrome.runtime.lastError) {
        console.warn('[K8s Mock Tracker]', chrome.runtime.lastError.message);
      }
    });
  });
})();
