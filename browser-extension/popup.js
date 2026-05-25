// Popup script for K8s API Mocker

document.addEventListener('DOMContentLoaded', async () => {
  const statusDiv = document.getElementById('status');
  const statusText = document.getElementById('statusText');
  const toggleBtn = document.getElementById('toggleBtn');
  const mockUrl = document.getElementById('mockUrl');
  const optionsBtn = document.getElementById('optionsBtn');
  const testBtn = document.getElementById('testBtn');
  const resetBtn = document.getElementById('resetBtn');
  
  // Load current status
  async function loadStatus() {
    const response = await chrome.runtime.sendMessage({ action: 'getStatus' });
    
    const isEnabled = response.enabled;
    
    // Update UI
    if (isEnabled) {
      statusDiv.classList.remove('disabled');
      statusDiv.classList.add('enabled');
      statusText.textContent = 'Enabled';
      toggleBtn.textContent = 'Disable';
      toggleBtn.classList.remove('disabled');
      toggleBtn.classList.add('enabled');
    } else {
      statusDiv.classList.remove('enabled');
      statusDiv.classList.add('disabled');
      statusText.textContent = 'Disabled';
      toggleBtn.textContent = 'Enable';
      toggleBtn.classList.remove('enabled');
      toggleBtn.classList.add('disabled');
    }
    
    mockUrl.textContent = response.config.mockServerUrl || 'http://localhost:8443';
    
    // TODO: Load actual stats from background
    document.getElementById('interceptedCount').textContent = '0';
    document.getElementById('redirectedCount').textContent = '0';
  }
  
  // Toggle enabled/disabled
  toggleBtn.addEventListener('click', async () => {
    await chrome.runtime.sendMessage({ action: 'toggle' });
    await loadStatus();
  });
  
  // Open options page
  optionsBtn.addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });
  
  // Test mock server connection
  testBtn.addEventListener('click', async () => {
    const response = await chrome.runtime.sendMessage({ action: 'getStatus' });
    const mockServerUrl = response.config.mockServerUrl;
    
    try {
      const testResponse = await fetch(`${mockServerUrl}/api/v1/namespaces`, {
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      });
      
      if (testResponse.ok) {
        alert('✅ Mock server is reachable!');
      } else {
        alert(`⚠️ Mock server responded with status: ${testResponse.status}`);
      }
    } catch (error) {
      alert(`❌ Cannot reach mock server:\n${error.message}\n\nMake sure the server is running at:\n${mockServerUrl}`);
    }
  });
  
  // Reset stats
  resetBtn.addEventListener('click', () => {
    document.getElementById('interceptedCount').textContent = '0';
    document.getElementById('redirectedCount').textContent = '0';
  });
  
  // Initial load
  await loadStatus();
});
