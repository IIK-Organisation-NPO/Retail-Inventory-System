import { saveSaleOffline } from './offlineDB';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

export const processSale = async (saleData, saleDetailsArray) => {
  const isOnline = navigator.onLine;
  const token = localStorage.getItem('token');

  if (isOnline) {
    // ==========================================
    // ONLINE FLOW: Send straight to Node.js -> MySQL
    // ==========================================
    try {
      const response = await fetch(`${API_BASE_URL}/sales`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        // Assuming your backend expects { sale, details }
        body: JSON.stringify({ sale: saleData, details: saleDetailsArray }) 
      });

      if (!response.ok) {
        throw new Error('Server rejected the sale');
      }

      const result = await response.json();
      
      return { 
        success: true, 
        mode: 'ONLINE', 
        saleId: result.saleId, 
        message: 'Sale saved to database successfully.' 
      };

    } catch (error) {
      console.error("Online sale failed, falling back to offline save:", error);
      // If the server is down or internet drops exactly at this moment, 
      // we fall back to saving it offline so the sale isn't lost.
      return await saveOffline(saleData, saleDetailsArray);
    }

  } else {
    // ==========================================
    // OFFLINE FLOW: Save to IndexedDB
    // ==========================================
    return await saveOffline(saleData, saleDetailsArray);
  }
};

// Helper function to save offline
const saveOffline = async (saleData, saleDetailsArray) => {
  try {
    const clientRequestID = await saveSaleOffline(saleData, saleDetailsArray);
    
    // ADD THIS LINE: Tell the OfflineStatus component to update the number!
    window.dispatchEvent(new Event('offline-sale-saved'));

    return { 
      success: true,
      mode: 'OFFLINE', 
      clientRequestID: clientRequestID,
      message: 'Device is offline. Sale saved locally and will sync when internet returns.' 
    };
  } catch (error) {
    console.error("Critical: Failed to save offline:", error);
    return { 
      success: false, 
      message: 'Failed to save the sale. Please try again.' 
    };
  }
};