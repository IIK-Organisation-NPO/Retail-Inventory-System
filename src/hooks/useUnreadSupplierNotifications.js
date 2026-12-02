import { useEffect, useState } from "react";

const NOTIFICATIONS_URL = "http://localhost:5000/api/supplier/notifications";
export const SUPPLIER_NOTIFICATIONS_CHANGED_EVENT = "supplier-notifications-changed";

export const notifySupplierNotificationsChanged = () => {
  window.dispatchEvent(new Event(SUPPLIER_NOTIFICATIONS_CHANGED_EVENT));
};

const useUnreadSupplierNotifications = () => {
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let fetching = false;

    const fetchUnreadCount = async () => {
      if (fetching) return;
      fetching = true;

      try {
        const token = localStorage.getItem("supplierToken") || localStorage.getItem("token");
        if (!token) {
          if (!cancelled) setUnreadCount(0);
          return;
        }

        const response = await fetch(NOTIFICATIONS_URL, {
          cache: "no-store",
          headers: { Authorization: `Bearer ${token}` },
        });
        const notifications = await response.json();
        if (!response.ok) {
          throw new Error(notifications.message || "Failed to load notifications.");
        }
        if (!Array.isArray(notifications)) {
          throw new Error("The server returned an invalid notifications response.");
        }

        if (!cancelled) {
          setUnreadCount(notifications.filter((notification) => !notification.read).length);
        }
      } catch (error) {
        if (!cancelled) console.error("Could not refresh supplier unread notifications:", error);
      } finally {
        fetching = false;
      }
    };

    fetchUnreadCount();
    const intervalId = window.setInterval(fetchUnreadCount, 30_000);
    window.addEventListener(SUPPLIER_NOTIFICATIONS_CHANGED_EVENT, fetchUnreadCount);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      window.removeEventListener(SUPPLIER_NOTIFICATIONS_CHANGED_EVENT, fetchUnreadCount);
    };
  }, []);

  return unreadCount;
};

export default useUnreadSupplierNotifications;
