/**
 * API Helper for Dashboard
 * 
 * Since the dashboard runs in chrome-extension:// context,
 * it can't use fetch interception. Instead, it communicates
 * directly with the service worker.
 */

export interface K8sApiResponse {
  status: number;
  statusText: string;
  headers: Record<string, string>;
  body: string;
}

export class DashboardAPI {
  /**
   * Make a K8s API request via service worker
   */
  static async request(url: string, method: string = 'GET', body?: any): Promise<K8sApiResponse> {
    try {
      const response = await chrome.runtime.sendMessage({
        type: 'handleK8sRequest',
        url: url,
        method: method,
        body: body ? JSON.stringify(body) : undefined
      });
      
      if (!response) {
        throw new Error('No response from service worker. Make sure the extension is running in in-browser mode.');
      }
      
      return response;
    } catch (error) {
      console.error('[Dashboard API] Error:', error);
      throw error;
    }
  }

  /**
   * Fetch and parse JSON
   */
  static async fetchJSON(url: string): Promise<any> {
    const response = await this.request(url, 'GET');
    
    if (response.status !== 200) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    
    return JSON.parse(response.body);
  }

  /**
   * Fetch as text
   */
  static async fetchText(url: string): Promise<string> {
    const response = await this.request(url, 'GET');
    
    if (response.status !== 200) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    
    return response.body;
  }

  /**
   * Create resource
   */
  static async create(url: string, data: any): Promise<any> {
    const response = await this.request(url, 'POST', data);
    
    if (response.status < 200 || response.status >= 300) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    
    return JSON.parse(response.body);
  }

  /**
   * Update resource
   */
  static async update(url: string, data: any): Promise<any> {
    const response = await this.request(url, 'PUT', data);
    
    if (response.status !== 200) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    
    return JSON.parse(response.body);
  }

  /**
   * Delete resource
   */
  static async delete(url: string): Promise<void> {
    const response = await this.request(url, 'DELETE');
    
    if (response.status !== 200 && response.status !== 204) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
  }

  /**
   * Get metrics
   */
  static async getMetrics(): Promise<string> {
    return this.fetchText('http://localhost:9000/metrics');
  }

  /**
   * Get logs
   */
  static async getLogs(source?: string): Promise<any> {
    const url = source 
      ? `http://localhost:9000/api/logs/${source}`
      : 'http://localhost:9000/api/logs';
    return this.fetchJSON(url);
  }

  /**
   * Get log sources
   */
  static async getLogSources(): Promise<string[]> {
    return this.fetchJSON('http://localhost:9000/api/logs/sources');
  }

  /**
   * Get resources
   */
  static async getResources(apiVersion: string, kind: string, namespace?: string): Promise<any> {
    let url = 'http://localhost:9000';
    
    if (apiVersion === 'v1') {
      url += '/api/v1';
    } else {
      url += `/apis/${apiVersion}`;
    }
    
    if (namespace) {
      url += `/namespaces/${namespace}`;
    }
    
    url += `/${kind.toLowerCase()}s`;
    
    return this.fetchJSON(url);
  }

  /**
   * Get Prometheus rules
   */
  static async getPrometheusRules(): Promise<any> {
    return this.fetchJSON('http://localhost:9000/api/prometheus/api/v1/rules');
  }

  /**
   * Get Alertmanager silences
   */
  static async getAlertmanagerSilences(): Promise<any> {
    return this.fetchJSON('http://localhost:9000/api/alertmanager/api/v2/silences');
  }
}
