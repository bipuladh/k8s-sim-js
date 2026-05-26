/**
 * Popup script for local server mode.
 */

const statusEl = document.getElementById('status');
const openDashboardBtn = document.getElementById('openDashboard');
const checkServerBtn = document.getElementById('checkServer');

interface CheckServerResponse {
  available: boolean;
  url: string;
}

function checkServer(): void {
  if (!statusEl) return;
  statusEl.textContent = 'Checking server...';
  statusEl.className = 'status disconnected';

  chrome.runtime.sendMessage({ type: 'checkServer' }, (response: CheckServerResponse | undefined) => {
    if (!statusEl) return;
    if (response?.available) {
      statusEl.textContent = `✅ Connected to ${response.url}`;
      statusEl.className = 'status connected';
    } else {
      statusEl.textContent = '❌ Server not running (see .env API_PORT, default 8444)';
      statusEl.className = 'status disconnected';
    }
  });
}

if (openDashboardBtn) {
  openDashboardBtn.addEventListener('click', () => {
    chrome.tabs.create({ url: 'http://localhost:8444/admin' });
  });
}

if (checkServerBtn) {
  checkServerBtn.addEventListener('click', checkServer);
}

checkServer();
