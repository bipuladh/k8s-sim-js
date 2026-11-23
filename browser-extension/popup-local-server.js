// Popup script for local server mode

const statusEl = document.getElementById('status');
const openDashboardBtn = document.getElementById('openDashboard');
const checkServerBtn = document.getElementById('checkServer');

// Check server status
function checkServer() {
  statusEl.textContent = 'Checking server...';
  statusEl.className = 'status disconnected';
  
  chrome.runtime.sendMessage({ type: 'checkServer' }, (response) => {
    if (response && response.available) {
      statusEl.textContent = `✅ Connected to ${response.url}`;
      statusEl.className = 'status connected';
    } else {
      statusEl.textContent = '❌ Server not running (see .env API_PORT, default 8444)';
      statusEl.className = 'status disconnected';
    }
  });
}

// Open admin dashboard (hosted by NestJS)
openDashboardBtn.addEventListener('click', () => {
  chrome.tabs.create({ url: 'http://localhost:8444/admin' });
});

// Open redirect rules (options page)
document.getElementById('openRedirectRules').addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
});

// Refresh status
checkServerBtn.addEventListener('click', checkServer);

// Check on popup open
checkServer();
