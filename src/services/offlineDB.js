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
      console.log("Database opened successfully");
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
    const clientRequestID = crypto.randomUUID(); 
    saleData.ClientRequestID = clientRequestID;

    // 1. Save the main Sale
    salesStore.put(saleData);

    // 2. Save the individual items (Bread, Milk, etc.)
    saleDetailsArray.forEach(detail => {
      detail.ClientRequestID = clientRequestID; // Link details to the sale
      detailsStore.add(detail);
    });

    // 3. Add to the Sync Queue so we know to send it to MySQL later
    const syncPayload = {
      action: 'CREATE_SALE',
      clientRequestID: clientRequestID,
      data: {
        sale: saleData,
        details: saleDetailsArray
      },
      status: 'PENDING', // Can be PENDING, SYNCED, or FAILED
      timestamp: new Date().toISOString()
    };
    
    queueStore.add(syncPayload);

    transaction.oncomplete = () => {
      console.log("Sale saved offline and added to sync queue!");
      resolve(clientRequestID);
    };

    transaction.onerror = (event) => {
      console.error("Transaction failed: ", event.target.error);
      reject(event.target.error);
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