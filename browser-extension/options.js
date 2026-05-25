// Options page script for K8s API Mocker

const DEFAULT_CONFIG = {
  enabled: true,
  mockServerUrl: 'http://localhost:8443',
  interceptPatterns: [
    '*://*/api/*',
    '*://*/apis/*',
    '*://*/api/v1/*',
    '*://*/apis/*/*'
  ],
  excludePatterns: [
    '*://localhost:8443/*',
    '*://127.0.0.1:8443/*'
  ],
  logRequests: true
};

document.addEventListener('DOMContentLoaded', async () => {
  const form = document.getElementById('optionsForm');
  const alert = document.getElementById('alert');
  const resetBtn = document.getElementById('resetBtn');
  const testBtn = document.getElementById('testBtn');
  
  // Load current configuration
  async function loadConfig() {
    const result = await chrome.storage.sync.get(['config']);
    const config = result.config || DEFAULT_CONFIG;
    
    document.getElementById('enabled').checked = config.enabled !== false;
    document.getElementById('logRequests').checked = config.logRequests !== false;
    document.getElementById('mockServerUrl').value = config.mockServerUrl || DEFAULT_CONFIG.mockServerUrl;
    document.getElementById('interceptPatterns').value = (config.interceptPatterns || DEFAULT_CONFIG.interceptPatterns).join('\n');
    document.getElementById('excludePatterns').value = (config.excludePatterns || DEFAULT_CONFIG.excludePatterns).join('\n');
  }
  
  // Show alert message
  function showAlert(message, type = 'success') {
    alert.textContent = message;
    alert.className = `alert ${type}`;
    alert.style.display = 'block';
    
    setTimeout(() => {
      alert.style.display = 'none';
    }, 3000);
  }
  
  // Save configuration
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const config = {
      enabled: document.getElementById('enabled').checked,
      logRequests: document.getElementById('logRequests').checked,
      mockServerUrl: document.getElementById('mockServerUrl').value.trim(),
      interceptPatterns: document.getElementById('interceptPatterns').value
        .split('\n')
        .map(p => p.trim())
        .filter(p => p.length > 0),
      excludePatterns: document.getElementById('excludePatterns').value
        .split('\n')
        .map(p => p.trim())
        .filter(p => p.length > 0)
    };
    
    // Validate mock server URL
    try {
      new URL(config.mockServerUrl);
    } catch (error) {
      showAlert('Invalid mock server URL. Please enter a valid URL.', 'error');
      return;
    }
    
    // Save to storage
    await chrome.storage.sync.set({ config });
    
    // Notify background script
    await chrome.runtime.sendMessage({ 
      action: 'updateConfig',
      config 
    });
    
    showAlert('✅ Settings saved successfully!', 'success');
  });
  
  // Reset to defaults
  resetBtn.addEventListener('click', async () => {
    if (confirm('Reset all settings to defaults?')) {
      await chrome.storage.sync.set({ config: DEFAULT_CONFIG });
      await loadConfig();
      
      // Notify background script
      await chrome.runtime.sendMessage({ 
        action: 'updateConfig',
        config: DEFAULT_CONFIG
      });
      
      showAlert('🔄 Settings reset to defaults', 'success');
    }
  });
  
  // Test connection
  testBtn.addEventListener('click', async () => {
    const mockServerUrl = document.getElementById('mockServerUrl').value.trim();
    
    if (!mockServerUrl) {
      showAlert('Please enter a mock server URL first', 'error');
      return;
    }
    
    try {
      const testResponse = await fetch(`${mockServerUrl}/api/v1/namespaces`, {
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      });
      
      if (testResponse.ok) {
        const data = await testResponse.json();
        const count = data.items?.length || 0;
        showAlert(`✅ Connected! Found ${count} namespaces`, 'success');
      } else {
        showAlert(`⚠️ Server responded with status: ${testResponse.status}`, 'error');
      }
    } catch (error) {
      showAlert(`❌ Cannot reach server: ${error.message}`, 'error');
    }
  });
  
  // Initial load
  await loadConfig();
});
