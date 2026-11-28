import { useEffect, useState } from "react";
import {
  discardFailedOfflineChanges,
  getOfflineQueueCounts,
  syncOfflineQueue,
} from "../../utils/apiClient";

function OfflineStatus() {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [isUsingCache, setIsUsingCache] = useState(false);
  const [queueCounts, setQueueCounts] = useState({ pending: 0, failed: 0, failureMessage: "" });

  const discardFailed = async () => {
    if (!window.confirm("These changes were rejected by the server and were not applied. Discard them from this device?")) {
      return;
    }
    try {
      await discardFailedOfflineChanges();
    } catch (error) {
      console.error("Could not discard failed offline changes:", error);
    }
  };

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const counts = await getOfflineQueueCounts();
        if (active) setQueueCounts(counts);
      } catch (error) {
        console.error("Could not read the offline sync queue:", error);
      }
    };
    const handleOnline = () => {
      setIsOnline(true);
      void syncOfflineQueue();
      void refresh();
    };
    const handleOffline = () => setIsOnline(false);
    const handleCachedData = () => setIsUsingCache(true);
    const handleOnlineResponse = () => setIsUsingCache(false);
    const handleAuthChange = () => {
      void syncOfflineQueue();
      void refresh();
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("offline-queue-change", refresh);
    window.addEventListener("offline-auth-change", handleAuthChange);
    window.addEventListener("offline-cache-used", handleCachedData);
    window.addEventListener("api-online-response", handleOnlineResponse);
    void refresh();
    if (navigator.onLine) void syncOfflineQueue();

    return () => {
      active = false;
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("offline-queue-change", refresh);
      window.removeEventListener("offline-auth-change", handleAuthChange);
      window.removeEventListener("offline-cache-used", handleCachedData);
      window.removeEventListener("api-online-response", handleOnlineResponse);
    };
  }, []);

  if (isOnline && !isUsingCache && queueCounts.pending === 0 && queueCounts.failed === 0) return null;

  return (
    <aside className="offline-status" role="status" aria-live="polite">
      {!isOnline
        ? "Offline — showing cached data where available."
        : isUsingCache
          ? "Some data is being shown from this device's cache."
          : "Internet connection restored."}
      {queueCounts.pending > 0 && ` ${queueCounts.pending} change(s) waiting to sync.`}
      {queueCounts.failed > 0 && ` ${queueCounts.failed} change(s) need attention.`}
      {queueCounts.failureMessage && ` ${queueCounts.failureMessage}`}
      {queueCounts.failed > 0 && (
        <button type="button" className="offline-status-dismiss" onClick={discardFailed}>
          Discard rejected changes
        </button>
      )}
    </aside>
  );
}

export default OfflineStatus;
