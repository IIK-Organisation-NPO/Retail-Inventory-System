import { useState, useEffect } from 'react';
import { getAllRecords } from '../../services/offlineDB';
import { syncOfflineData } from '../../services/syncService';

const OfflineStatus = () => {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [pendingCount, setPendingCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);

  // Function to check how many items are in the SyncQueue
  const checkPendingCount = async () => {
    try {
      const queue = await getAllRecords('SyncQueue');
      setPendingCount(queue.length);
    } catch (error) {
      console.error("Failed to check pending count", error);
    }
  };

  useEffect(() => {
    // 1. Listen for browser online/offline changes
    const handleOnline = () => {
      setIsOnline(true);
      checkPendingCount(); // Check queue when coming back online
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // 2. Listen for our custom event (fired when a new sale is saved offline)
    const handleNewOfflineSale = () => checkPendingCount();
    window.addEventListener('offline-sale-saved', handleNewOfflineSale);

    // 3. Initial check on load
    const initialCheck = window.setTimeout(checkPendingCount, 0);

    // 4. Optional: Poll the database every 30 seconds just to be safe
    const interval = setInterval(checkPendingCount, 30000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('offline-sale-saved', handleNewOfflineSale);
      window.clearTimeout(initialCheck);
      clearInterval(interval);
    };
  }, []);

  const handleManualSync = async () => {
    setIsSyncing(true);
    await syncOfflineData();
    await checkPendingCount();
    setIsSyncing(false);
  };

  // --- STYLES (Inline for easy copy-paste, adjust to match your CSS later) ---
  const containerStyle = {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '10px 15px',
    margin: '10px',
    borderRadius: '8px',
    fontSize: '13px',
    fontWeight: 'bold',
    backgroundColor: isOnline ? '#e6f4ea' : '#fce8e6',
    color: isOnline ? '#137333' : '#c5221f',
    border: `1px solid ${isOnline ? '#137333' : '#c5221f'}`
  };

  const dotStyle = {
    height: '10px',
    width: '10px',
    borderRadius: '50%',
    backgroundColor: isOnline ? '#137333' : '#c5221f',
    marginRight: '8px',
    display: 'inline-block'
  };

  const syncBtnStyle = {
    backgroundColor: '#1a73e8',
    color: 'white',
    border: 'none',
    padding: '4px 8px',
    borderRadius: '4px',
    cursor: 'pointer',
    fontSize: '12px'
  };

  return (
    <div style={containerStyle}>
      <div style={{ display: 'flex', alignItems: 'center' }}>
        <span style={dotStyle}></span>
        {isOnline ? 'Online' : 'Offline Mode'}
      </div>
      
      {pendingCount > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span>{pendingCount} pending</span>
          {isOnline && (
            <button 
              onClick={handleManualSync} 
              disabled={isSyncing}
              style={syncBtnStyle}
            >
              {isSyncing ? 'Syncing...' : 'Sync Now'}
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default OfflineStatus;