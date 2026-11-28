import { API_ORIGIN, apiFetch } from "../utils/apiClient.js";
import { useEffect, useState } from "react";

const API_BASE = API_ORIGIN;

const useUnreadNotificationCount = (role) => {
  const [unreadCount, setUnreadCount] = useState(0);
  const storeId = role === "STAFF" ? localStorage.getItem("activeStoreId") : null;

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token || (role === "STAFF" && !storeId)) return;

    let active = true;

    const fetchUnreadCount = async () => {
      try {
        const query = role === "STAFF"
          ? `?storeId=${encodeURIComponent(storeId)}`
          : "";
        const response = await apiFetch(`${API_BASE}/api/notifications${query}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Failed to load notification count.");
        }

        if (active) {
          setUnreadCount(data.filter((notification) => Number(notification.IsRead) !== 1).length);
        }
      } catch (error) {
        console.error("GET UNREAD NOTIFICATION COUNT ERROR:", error);
      }
    };

    fetchUnreadCount();
    window.addEventListener("notifications:updated", fetchUnreadCount);
    window.addEventListener("focus", fetchUnreadCount);
    return () => {
      active = false;
      window.removeEventListener("notifications:updated", fetchUnreadCount);
      window.removeEventListener("focus", fetchUnreadCount);
    };
  }, [role, storeId]);

  return unreadCount;
};

export default useUnreadNotificationCount;
