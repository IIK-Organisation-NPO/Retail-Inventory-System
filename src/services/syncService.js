import { getAllRecords, deleteRecord } from './offlineDB';

// Update this if your backend runs on a different port or URL
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

// A flag to prevent multiple syncs from running at the same time
let isSyncing = false;

export const syncOfflineData = async () => {
  // 1. Check if we have internet
  if (!navigator.onLine) {
    console.log("📴 Offline: Sync postponed until internet returns.");
    return;
  }

  // 2. Prevent double-syncing
  if (isSyncing) return;
  isSyncing = true;

  try {
    // Get the auth token (Adjust this based on how your app stores tokens)
    const token = localStorage.getItem('token'); 
    
    // 3. Get all items in the sync queue
    const queue = await getAllRecords('SyncQueue');
    const pendingItems = queue.filter(item => item.status === 'PENDING');

    if (pendingItems.length === 0) {
      console.log("✅ Nothing to sync. Queue is empty.");
      isSyncing = false;
      return;
    }

    console.log(`🔄 Found ${pendingItems.length} pending records. Syncing to MySQL...`);

    // 4. Send items to the backend one by one
    for (const item of pendingItems) {
      try {
        const response = await fetch(`${API_BASE_URL}/sync`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}` // Send token so backend knows who is syncing
          },
          body: JSON.stringify(item) // Contains action, clientRequestID, and data
        });

        if (response.ok) {
          // SUCCESS: Backend saved it to MySQL. Delete it from the offline queue.
          await deleteRecord('SyncQueue', item.QueueID);
          console.log(`✅ Successfully synced record: ${item.clientRequestID}`);
        } else {
          // FAILED: Backend rejected it (e.g., validation error)
          console.error(`❌ Server rejected record: ${item.clientRequestID}`, await response.text());
          
          // Optional: Mark it as FAILED so it doesn't block the queue, or keep it PENDING to retry later
          // item.status = 'FAILED'; 
          // await saveRecord('SyncQueue', item); 
        }
      } catch (error) {
        // NETWORK FAILURE during the fetch (internet dropped again)
        console.error("❌ Network error during sync:", error);
        break; // Stop syncing the rest, wait for next time
      }
    }
  } catch (error) {
    console.error("❌ Sync Service Error:", error);
  } finally {
    isSyncing = false; // Release the lock
  }
};

// Automatically trigger sync when internet connection is restored
window.addEventListener('online', () => {
  console.log("🌐 Internet restored! Triggering automatic sync...");
  syncOfflineData();
});