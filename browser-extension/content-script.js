// Content script to intercept fetch and WebSocket requests
(function() {
  console.log('[K8s Mock] Content script loaded');

  // Store original fetch
  const originalFetch = window.fetch;

  // Override fetch
  window.fetch = async function(...args) {
    const [resource, config] = args;
    const url = typeof resource === 'string' ? resource : resource.url;
    const method = config?.method || 'GET';

    // Check if this is a K8s/monitoring request
    if (isK8sRequest(url)) {
      console.log(`[K8s Mock] Intercepting fetch: ${method} ${url}`);

      try {
        // Get mock data from service worker
        const response = await chrome.runtime.sendMessage({
          type: 'handleK8sRequest',
          url: url,
          method: method,
          body: config?.body
        });

        // Create a Response object
        const headers = new Headers(response.headers);
        const blob = new Blob([response.body], { 
          type: headers.get('Content-Type') || 'application/json' 
        });

        return new Response(blob, {
          status: response.status,
          statusText: response.statusText || 'OK',
          headers: headers
        });
      } catch (error) {
        console.error('[K8s Mock] Error intercepting fetch:', error);
        // Fall back to original fetch on error
        return originalFetch.apply(this, args);
      }
    }

    // Not a K8s request, use original fetch
    return originalFetch.apply(this, args);
  };

  // Store original WebSocket
  const OriginalWebSocket = window.WebSocket;

  // Override WebSocket
  window.WebSocket = function(url, protocols) {
    console.log(`[K8s Mock] WebSocket connection attempt: ${url}`);

    // Check if this is a K8s watch request
    if (isK8sWebSocket(url)) {
      console.log(`[K8s Mock] Intercepting WebSocket: ${url}`);
      return new MockWebSocket(url, protocols);
    }

    // Not a K8s request, use original WebSocket
    return new OriginalWebSocket(url, protocols);
  };

  // Copy static properties
  window.WebSocket.CONNECTING = OriginalWebSocket.CONNECTING;
  window.WebSocket.OPEN = OriginalWebSocket.OPEN;
  window.WebSocket.CLOSING = OriginalWebSocket.CLOSING;
  window.WebSocket.CLOSED = OriginalWebSocket.CLOSED;

  // Mock WebSocket implementation
  class MockWebSocket extends EventTarget {
    constructor(url, protocols) {
      super();
      this.url = url;
      this.protocols = protocols;
      this.readyState = MockWebSocket.CONNECTING;
      this.bufferedAmount = 0;
      this.extensions = '';
      this.protocol = '';
      this.binaryType = 'blob';

      // Event handlers
      this.onopen = null;
      this.onclose = null;
      this.onerror = null;
      this.onmessage = null;

      // Initialize connection
      this._init();
    }

    async _init() {
      try {
        console.log(`[K8s Mock] Initializing mock WebSocket for: ${this.url}`);

        // Parse URL and get initial data
        const urlObj = new URL(this.url, window.location.origin);
        const watch = urlObj.searchParams.get('watch');
        const resourceVersion = urlObj.searchParams.get('resourceVersion') || '0';

        if (watch !== 'true') {
          console.warn('[K8s Mock] WebSocket URL does not have watch=true');
        }

        // Request watch stream setup from service worker
        const response = await chrome.runtime.sendMessage({
          type: 'handleK8sWatch',
          url: this.url,
          resourceVersion: resourceVersion
        });

        if (!response.success) {
          throw new Error(response.error || 'Failed to setup watch');
        }

        // Set up listener for watch events
        this._setupWatchListener(response.watchId);

        // Connection successful
        this.readyState = MockWebSocket.OPEN;
        
        // Dispatch open event
        const openEvent = new Event('open');
        this.dispatchEvent(openEvent);
        if (this.onopen) {
          this.onopen(openEvent);
        }

        console.log(`[K8s Mock] WebSocket connected (watchId: ${response.watchId})`);

        // Send initial ADDED events if there are initial items
        if (response.initialItems && response.initialItems.length > 0) {
          for (const item of response.initialItems) {
            this._sendEvent('ADDED', item);
          }
        }

        // Start periodic updates
        this._startPeriodicUpdates(response.watchId);

      } catch (error) {
        console.error('[K8s Mock] Error initializing WebSocket:', error);
        this.readyState = MockWebSocket.CLOSED;
        
        const errorEvent = new Event('error');
        errorEvent.error = error;
        this.dispatchEvent(errorEvent);
        if (this.onerror) {
          this.onerror(errorEvent);
        }

        const closeEvent = new CloseEvent('close', {
          code: 1006,
          reason: error.message,
          wasClean: false
        });
        this.dispatchEvent(closeEvent);
        if (this.onclose) {
          this.onclose(closeEvent);
        }
      }
    }

    _setupWatchListener(watchId) {
      // Listen for watch events from service worker
      chrome.runtime.onMessage.addListener((message) => {
        if (message.type === 'watchEvent' && message.watchId === watchId) {
          this._sendEvent(message.eventType, message.object);
        }
      });
    }

    _sendEvent(type, object) {
      if (this.readyState !== MockWebSocket.OPEN) {
        return;
      }

      const watchEvent = {
        type: type,
        object: object
      };

      const messageEvent = new MessageEvent('message', {
        data: JSON.stringify(watchEvent)
      });

      this.dispatchEvent(messageEvent);
      if (this.onmessage) {
        this.onmessage(messageEvent);
      }
    }

    _startPeriodicUpdates(watchId) {
      // Send periodic MODIFIED events to simulate resource updates
      this._updateInterval = setInterval(async () => {
        if (this.readyState !== MockWebSocket.OPEN) {
          clearInterval(this._updateInterval);
          return;
        }

        try {
          // Request periodic update from service worker
          const response = await chrome.runtime.sendMessage({
            type: 'getWatchUpdate',
            watchId: watchId
          });

          if (response.event) {
            this._sendEvent(response.event.type, response.event.object);
          }
        } catch (error) {
          console.error('[K8s Mock] Error getting watch update:', error);
        }
      }, 5000); // Update every 5 seconds
    }

    send(data) {
      if (this.readyState !== MockWebSocket.OPEN) {
        throw new Error('WebSocket is not open');
      }
      console.log('[K8s Mock] WebSocket send (no-op for watch):', data);
    }

    close(code = 1000, reason = '') {
      if (this.readyState === MockWebSocket.CLOSED || 
          this.readyState === MockWebSocket.CLOSING) {
        return;
      }

      console.log(`[K8s Mock] Closing WebSocket: ${this.url}`);

      this.readyState = MockWebSocket.CLOSING;

      // Clear update interval
      if (this._updateInterval) {
        clearInterval(this._updateInterval);
      }

      // Notify service worker to cleanup watch
      chrome.runtime.sendMessage({
        type: 'closeWatch',
        url: this.url
      }).catch(() => {});

      this.readyState = MockWebSocket.CLOSED;

      const closeEvent = new CloseEvent('close', {
        code: code,
        reason: reason,
        wasClean: true
      });

      this.dispatchEvent(closeEvent);
      if (this.onclose) {
        this.onclose(closeEvent);
      }
    }
  }

  // Add constants to MockWebSocket
  MockWebSocket.CONNECTING = 0;
  MockWebSocket.OPEN = 1;
  MockWebSocket.CLOSING = 2;
  MockWebSocket.CLOSED = 3;

  function isK8sRequest(url) {
    try {
      const urlObj = new URL(url, window.location.origin);
      const path = urlObj.pathname;
      
      return (
        path.includes('/api/') ||
        path.includes('/apis/') ||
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

  function isK8sWebSocket(url) {
    try {
      // Check if it's a WebSocket URL (ws:// or wss://)
      if (!url.startsWith('ws://') && !url.startsWith('wss://')) {
        return false;
      }

      const urlObj = new URL(url);
      const path = urlObj.pathname;
      
      // Check if it's a Kubernetes API path
      const isK8sPath = (
        path.includes('/api/kubernetes/') ||
        path.includes('/api/v1/') ||
        path.includes('/apis/')
      );

      // Check if it has watch parameter
      const hasWatch = urlObj.searchParams.get('watch') === 'true';

      return isK8sPath || hasWatch;
    } catch (e) {
      return false;
    }
  }

  console.log('[K8s Mock] Fetch and WebSocket interceptors installed');
})();
