import { getAllRecords, saveRecord, deleteRecord } from './offlineDB';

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

  // 2. Nothing can be sent until someone is logged in
  if (!localStorage.getItem('token')) return;

  // 3. Prevent double-syncing
  if (isSyncing) return;
  isSyncing = true;

  try {
    // 4. Get all items in the sync queue
    const queue = await getAllRecords('SyncQueue');
    const pendingItems = queue.filter(item => item.status === 'PENDING');

    if (pendingItems.length === 0) return;

    console.log(`🔄 Found ${pendingItems.length} pending records. Syncing to MySQL...`);

    // 5. Send items to the backend one by one
    for (const item of pendingItems) {
      try {
        const response = await fetch(`${API_BASE_URL}/sync`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('token')}` // so the backend knows who is syncing
          },
          body: JSON.stringify(item) // Contains action, clientRequestID, and data
        });

        if (response.ok) {
          // SUCCESS: saved to MySQL, so delete it from the offline queue
          await deleteRecord('SyncQueue', item.QueueID);
          console.log(`✅ Successfully synced record: ${item.clientRequestID}`);
          continue;
        }

        const message = await response.text();
        console.error(`❌ Server rejected record: ${item.clientRequestID}`, message);

        // Login expired or server problem: stop and try again later
        if (response.status === 401 || response.status >= 500) break;

        // Not allowed or route missing: keep it PENDING and try again later
        if (response.status === 403 || response.status === 404) continue;

        // Bad data: mark it FAILED so it is not sent over and over
        await saveRecord('SyncQueue', { ...item, status: 'FAILED', error: message });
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

// Call this once when the app starts (main.jsx does this)
export const startAutoSync = () => {
  window.addEventListener('online', syncOfflineData); // internet came back
  setInterval(syncOfflineData, 60000);                // retry every minute
  syncOfflineData();                                  // and try right now
};