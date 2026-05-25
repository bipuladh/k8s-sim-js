// Popup script for in-browser mode

document.addEventListener('DOMContentLoaded', async () => {
  // Load stats
  loadStats();

  // Open Dashboard button
  document.getElementById('openDashboard').addEventListener('click', () => {
    // Check if dashboard is built
    chrome.runtime.sendMessage({ action: 'checkDashboard' }, (response) => {
      if (response.exists) {
        // Open dashboard in new tab
        chrome.tabs.create({
          url: chrome.runtime.getURL('dist/dashboard.html')
        });
      } else {
        alert('Dashboard not built yet!\n\nPlease build the UI first:\n./build-extension-ui.sh');
      }
    });
  });

  // Test Connection button
  document.getElementById('testConnection').addEventListener('click', async () => {
    try {
      // Test by fetching from in-browser API
      const response = await fetch('https://test-cluster.com/api/v1/namespaces');
      
      if (response.ok) {
        const data = await response.json();
        alert(`✅ In-Browser API Working!\n\nFound ${data.items?.length || 0} namespaces`);
      } else {
        alert('⚠️ Response received but not OK');
      }
    } catch (error) {
      alert(`❌ Error: ${error.message}\n\nMake sure extension is enabled.`);
    }
  });

  // Reset Data button
  document.getElementById('resetData').addEventListener('click', () => {
    if (confirm('Reset to default data?\n\nThis will delete all current resources.')) {
      chrome.runtime.sendMessage({ action: 'resetData' }, () => {
        alert('✅ Data reset! Extension reloaded with default data.');
        loadStats();
      });
    }
  });

  // Export State button
  document.getElementById('exportState').addEventListener('click', () => {
    chrome.runtime.sendMessage({ action: 'exportState' }, (response) => {
      const state = response.state;
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      
      const a = document.createElement('a');
      a.href = url;
      a.download = `k8s-mock-state-${Date.now()}.json`;
      a.click();
      
      URL.revokeObjectURL(url);
    });
  });
});

async function loadStats() {
  try {
    // Fetch resources to get counts
    const podsResponse = await fetch('https://test.com/api/v1/pods');
    const nodesResponse = await fetch('https://test.com/api/v1/nodes');
    
    if (podsResponse.ok) {
      const podsData = await podsResponse.json();
      document.getElementById('podsCount').textContent = podsData.items?.length || 0;
    }
    
    if (nodesResponse.ok) {
      const nodesData = await nodesResponse.json();
      document.getElementById('nodesCount').textContent = nodesData.items?.length || 0;
    }
  } catch (error) {
    console.error('Failed to load stats:', error);
    document.getElementById('podsCount').textContent = '?';
    document.getElementById('nodesCount').textContent = '?';
  }
}
