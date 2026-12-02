export const STORE_OWNER_NOTIFICATIONS = [
  {
    id: 1,
    type: "stock",
    title: "Low stock",
    message: "Rama Margarine 500g is out of stock",
    timestamp: "13 Nov, 08:00",
    dotColor: "red",
  },
  {
    id: 2,
    type: "stock",
    title: "Low stock",
    message: "Albany Superior White Bread is below reorder level (12 of 15)",
    timestamp: "13 Nov, 08:00",
    dotColor: "red",
  },
  {
    id: 3,
    type: "quotes",
    title: "New supplier quote",
    message: "Tiger Brands Ltd quoted for Ace Maize Meal 2.5kg",
    timestamp: "13 Nov, 07:30",
    dotColor: "blue",
  },
  {
    id: 4,
    type: "quotes",
    title: "New supplier quote",
    message: "Pioneer Foods quoted for Ace Maize Meal 2.5kg",
    timestamp: "12 Nov, 16:10",
    dotColor: "blue",
  },
  {
    id: 5,
    type: "system",
    title: "System announcement",
    message: "Welcome to the pilot. Please record every sale.",
    timestamp: "10 Nov, 09:00",
    dotColor: "black",
  },
];

const READ_NOTIFICATION_IDS_KEY = "spazanet.storeOwner.readNotificationIds";
export const STORE_OWNER_NOTIFICATIONS_CHANGED = "store-owner-notifications-changed";

export const notifyStoreOwnerNotificationsChanged = () => {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(STORE_OWNER_NOTIFICATIONS_CHANGED));
  }
};

const readNotificationIds = () => {
  try {
    const savedIds = localStorage.getItem(READ_NOTIFICATION_IDS_KEY);
    if (!savedIds) return new Set();
    const parsedIds = JSON.parse(savedIds);
    if (Array.isArray(parsedIds)) return new Set(parsedIds.map(String));
    console.error("Saved notification read state is invalid.");
  } catch (error) {
    console.error("Could not load notification read state:", error);
  }
  return new Set();
};

const saveNotificationIds = (ids) => {
  try {
    localStorage.setItem(READ_NOTIFICATION_IDS_KEY, JSON.stringify([...ids]));
  } catch (error) {
    console.error("Could not save notification read state:", error);
    return false;
  }

  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(STORE_OWNER_NOTIFICATIONS_CHANGED));
  }
  return true;
};

export const getStoreOwnerNotifications = () => {
  const readIds = readNotificationIds();
  return STORE_OWNER_NOTIFICATIONS.map((notification) => ({
    ...notification,
    read: readIds.has(String(notification.id)),
  }));
};

export const getUnreadStoreOwnerNotificationCount = () =>
  getStoreOwnerNotifications().filter((notification) => !notification.read).length;

export const markStoreOwnerNotificationRead = (notificationId) => {
  const readIds = readNotificationIds();
  readIds.add(String(notificationId));
  return saveNotificationIds(readIds);
};

export const markAllStoreOwnerNotificationsRead = () =>
  saveNotificationIds(new Set(STORE_OWNER_NOTIFICATIONS.map((notification) => String(notification.id))));
