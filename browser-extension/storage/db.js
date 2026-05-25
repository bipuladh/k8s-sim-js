/**
 * In-Browser Storage Layer using IndexedDB
 * Stores all Kubernetes resources locally in the browser
 */

class K8sDatabase {
  constructor() {
    this.dbName = 'k8s-mock-db';
    this.version = 1;
    this.db = null;
  }

  async init() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.version);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        this.db = request.result;
        resolve(this.db);
      };

      request.onupgradeneeded = (event) => {
        const db = event.target.result;

        // Create object stores for each resource type
        const stores = [
          'pods',
          'nodes',
          'deployments',
          'services',
          'namespaces',
          'configmaps',
          'secrets',
          'statefulsets',
          'daemonsets',
          'replicasets',
          'crds',
          'customResources',
          'logs',
          'metrics',
          'controllers',
          'hooks',
        ];

        stores.forEach((storeName) => {
          if (!db.objectStoreNames.contains(storeName)) {
            const store = db.createObjectStore(storeName, {
              keyPath: 'metadata.uid',
            });

            // Add indexes
            store.createIndex('name', 'metadata.name', { unique: false });
            store.createIndex('namespace', 'metadata.namespace', { unique: false });
            store.createIndex('kind', 'kind', { unique: false });
          }
        });
      };
    });
  }

  // Generic CRUD operations
  async create(storeName, resource) {
    // Ensure db is initialized
    if (!this.db) {
      await this.init();
    }
    
    if (!resource.metadata.uid) {
      resource.metadata.uid = this.generateUID();
    }
    if (!resource.metadata.creationTimestamp) {
      resource.metadata.creationTimestamp = new Date().toISOString();
    }

    const tx = this.db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    await store.add(resource);
    return resource;
  }

  async read(storeName, uid) {
    const tx = this.db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    return await store.get(uid);
  }

  async update(storeName, resource) {
    const tx = this.db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    await store.put(resource);
    return resource;
  }

  async delete(storeName, uid) {
    const tx = this.db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    await store.delete(uid);
  }

  async list(storeName, namespace = null) {
    // Ensure db is initialized
    if (!this.db) {
      await this.init();
    }
    
    const tx = this.db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);

    if (namespace) {
      const index = store.index('namespace');
      const results = await index.getAll(namespace);
      // Ensure we return an array
      return Array.isArray(results) ? results : (results ? [results] : []);
    }

    const results = await store.getAll();
    // Ensure we return an array
    return Array.isArray(results) ? results : (results ? [results] : []);
  }

  async getByName(storeName, name, namespace = null) {
    const items = await this.list(storeName, namespace);
    return items.find((item) => item.metadata.name === name);
  }

  // Helper methods
  generateUID() {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  async clear(storeName) {
    const tx = this.db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    await store.clear();
  }

  async clearAll() {
    const stores = [
      'pods',
      'nodes',
      'deployments',
      'services',
      'namespaces',
      'configmaps',
      'secrets',
      'statefulsets',
      'daemonsets',
      'replicasets',
      'crds',
      'customResources',
    ];

    for (const store of stores) {
      await this.clear(store);
    }
  }

  // State management
  async exportState() {
    const state = {};
    const stores = Array.from(this.db.objectStoreNames);

    for (const storeName of stores) {
      state[storeName] = await this.list(storeName);
    }

    return state;
  }

  async importState(state) {
    await this.clearAll();

    for (const [storeName, resources] of Object.entries(state)) {
      const tx = this.db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);

      for (const resource of resources) {
        await store.add(resource);
      }
    }
  }
}

// Initialize and export singleton
const db = new K8sDatabase();

// Auto-initialize
db.init().then(() => {
  console.log('[K8s DB] Initialized');
});

export default db;
