// Content script running in ISOLATED world to forward tracking data
(function() {
  console.log('[K8s Mock Tracker] Listening for intercepted requests...');

  // Listen for request tracking events from MAIN world
  window.addEventListener('k8s-mock-request', (event) => {
    const detail = event.detail;
    
    console.log('[K8s Mock Tracker] Request intercepted:', detail.originalUrl);
    
    // Forward to background script
    chrome.runtime.sendMessage({
      type: 'trackRequest',
      originalUrl: detail.originalUrl,
      rewrittenUrl: detail.rewrittenUrl,
      method: detail.method
    }, (response) => {
      if (chrome.runtime.lastError) {
        // Extension context invalidated or background script not responding
        console.warn('[K8s Mock Tracker] Could not send request tracking:', chrome.runtime.lastError.message);
      }
    });
  });

  console.log('[K8s Mock Tracker] ✅ Tracker ready');
})();

