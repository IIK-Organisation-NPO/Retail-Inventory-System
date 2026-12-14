const DB_NAME = 'RuralRetailOfflineDB';
const DB_VERSION = 1;

// Initialize the database
export const initDB = () => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = (event) => {
      console.error("Database error: ", event.target.error);
      reject("Error opening database");
    };

    request.onsuccess = (event) => {
      resolve(event.target.result);
    };

    // This runs only the first time, or when we increase DB_VERSION
    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      // 1. Products Store
      if (!db.objectStoreNames.contains('Products')) {
        db.createObjectStore('Products', { keyPath: 'ProductID' });
      }

      // 2. Inventory Store (Local Stock)
      if (!db.objectStoreNames.contains('Inventory')) {
        db.createObjectStore('Inventory', { keyPath: 'InventoryID' });
      }

      // 3. Offline Users (For offline login)
      if (!db.objectStoreNames.contains('OfflineUsers')) {
        db.createObjectStore('OfflineUsers', { keyPath: 'UserID' });
      }

      // 4. Sales Store
      if (!db.objectStoreNames.contains('Sales')) {
        // We use ClientRequestID to prevent duplicates when syncing
        db.createObjectStore('Sales', { keyPath: 'ClientRequestID' });
      }

      // 5. SaleDetails Store
      if (!db.objectStoreNames.contains('SaleDetails')) {
        // Auto-increment ID for the local detail records
        db.createObjectStore('SaleDetails', { keyPath: 'LocalDetailID', autoIncrement: true });
      }

      // 6. Sync Queue (This tracks what needs to be sent to MySQL)
      if (!db.objectStoreNames.contains('SyncQueue')) {
        db.createObjectStore('SyncQueue', { keyPath: 'QueueID', autoIncrement: true });
      }
    };
  });
};

// Helper: Save data to a specific table
export const saveRecord = async (storeName, data) => {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([storeName], 'readwrite');
    const store = transaction.objectStore(storeName);
    const request = store.put(data);

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

// Helper: Get all data from a table
export const getAllRecords = async (storeName) => {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([storeName], 'readonly');
    const store = transaction.objectStore(storeName);
    const request = store.getAll();

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

// crypto.randomUUID() only exists on localhost or https, so keep a backup
export const makeID = () =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;

// SPECIAL FUNCTION: Save a Sale Offline
// This saves the main sale, the items purchased, and adds it to the Sync Queue
export const saveSaleOffline = async (saleData, saleDetailsArray) => {
  const db = await initDB();

  return new Promise((resolve, reject) => {
    // We use one transaction so if one part fails, nothing is saved (Data Integrity)
    const transaction = db.transaction(['Sales', 'SaleDetails', 'SyncQueue'], 'readwrite');

    const salesStore = transaction.objectStore('Sales');
    const detailsStore = transaction.objectStore('SaleDetails');
    const queueStore = transaction.objectStore('SyncQueue');

    // Generate a unique ID for this specific offline action
    const clientRequestID = saleData.ClientRequestID || makeID(); // reuse the till's ID

    // Copy the data so we don't change the caller's objects
    const sale = {
      ...saleData,
      ClientRequestID: clientRequestID,
      SaleDate: saleData.SaleDate || new Date().toISOString(), // when the sale happened
    };
    const details = saleDetailsArray.map(d => ({ ...d, ClientRequestID: clientRequestID }));

    // 1. Save the main Sale
    salesStore.put(sale);

    // 2. Save the individual items (Bread, Milk, etc.)
    details.forEach(detail => detailsStore.add({ ...detail }));

    // 3. Add to the Sync Queue so we know to send it to MySQL later
    queueStore.add({
      action: 'CREATE_SALE',
      clientRequestID,
      data: { sale, details },
      status: 'PENDING', // Can be PENDING or FAILED (synced items are deleted)
      timestamp: new Date().toISOString()
    });

    transaction.oncomplete = () => {
      console.log("Sale saved offline and added to sync queue!");
      resolve(clientRequestID);
    };

    transaction.onabort = () => {
      console.error("Transaction failed: ", transaction.error);
      reject(transaction.error);
    };
  });
};

// Helper: Delete a record (used when sync is successful)
export const deleteRecord = async (storeName, key) => {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([storeName], 'readwrite');
    const store = transaction.objectStore(storeName);
    const request = store.delete(key);

    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
};