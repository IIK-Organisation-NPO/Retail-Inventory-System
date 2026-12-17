// Backend/services/ownerNotificationService.js
//
// notifications.NotificationType is an ENUM: 'stock','quotes','system','requests','orders'.
// Anything else is rejected by MySQL ("Data truncated for column 'NotificationType'").
//
// Store owner notification preferences live in the EXISTING `notifications` table
// (no database changes). One hidden row per owner per event:
//   <owner column>   = the owner
//   NotificationType = 'system'
//   Title            = 'SETTING:<EVENT_KEY>'   (e.g. SETTING:LOW_STOCK)  <- how these rows are found
//   Message          = JSON, e.g. {"inApp":true,"email":false}
//   IsRead           = 1  (so it is never counted as unread)
//
// IMPORTANT: every query that lists an owner's notifications must hide these rows:
//   AND Title NOT LIKE 'SETTING:%'
//
// MANDATORY EVENTS: an event with `mandatory: true` (procurement updates) ignores the owner's
// choices and is always sent in the app AND by email.
const db = require('../config/db');
const { sendEmail } = require('../config/email');

// Works whether config/db exports a callback pool or a promise pool
const pool = typeof db.promise === 'function' ? db.promise() : db;

// Settings rows start their Title with this
const SETTING_PREFIX = 'SETTING:';
const SETTING_TYPE = 'system';

// Same events and rules as StoreOwner_Settings.jsx.
// available: false means that channel is "Not available" for the event.
// type: the notifications.NotificationType used when the event is shown in the app.
const EVENTS = [
  {
    id: 'lowStock', key: 'LOW_STOCK', label: 'Low stock', type: 'stock',
    available: { app: true, email: true }, defaults: { app: true, email: true },
  },
  {
    id: 'supplierQuote', key: 'SUPPLIER_QUOTE', label: 'New supplier quote', type: 'quotes',
    available: { app: true, email: true }, defaults: { app: true, email: false },
  },
  {
    id: 'procurementUpdates', key: 'PROCUREMENT_UPDATES', label: 'Procurement request updates', type: 'orders',
    available: { app: false, email: true }, defaults: { app: false, email: true },
    // Always sent in the app and by email, whatever the owner's settings say
    mandatory: true,
  },
  {
    id: 'announcements', key: 'ANNOUNCEMENTS', label: 'System announcements', type: 'system',
    available: { app: true, email: false }, defaults: { app: true, email: false },
  },
];

const LOW_STOCK_TYPE = 'stock';

// Read the real column names once, so this works whatever the table calls them
let columnCache = null;
const getNotificationColumns = async () => {
  if (columnCache) return columnCache;

  const [cols] = await pool.query('SHOW COLUMNS FROM notifications');
  const names = cols.map((c) => c.Field);
  const find = (wanted) =>
    names.find((name) => name.toLowerCase().replace(/_/g, '') === wanted);

  const idColumn = cols.find((c) => c.Key === 'PRI')?.Field;
  const roleColumns = {
    OWNER: find('ownerid'),
    STAFF: find('staffid'),
    ADMIN: find('adminid'),
    SUPPLIER: find('supplierid'),
  };

  if (!roleColumns.OWNER || !idColumn) {
    throw new Error('notifications table is missing its owner or primary key column');
  }

  columnCache = {
    idColumn,
    ownerColumn: roleColumns.OWNER,
    // Optional: lets a notification say which store it is about
    storeColumn: find('storeid') || null,
    roleColumns,
  };
  return columnCache;
};

// Returns { lowStock: { app, email }, ... } with null for "Not available"
const loadOwnerPreferences = async (ownerId) => {
  const { ownerColumn } = await getNotificationColumns();

  const [rows] = await pool.query(
    `SELECT Title, Message
       FROM notifications
      WHERE \`${ownerColumn}\` = ? AND Title LIKE ?`,
    [ownerId, `${SETTING_PREFIX}%`]
  );

  const saved = {};
  rows.forEach((row) => {
    try {
      const value = JSON.parse(row.Message);
      saved[row.Title.slice(SETTING_PREFIX.length)] = {
        app: !!value.inApp,
        email: !!value.email,
      };
    } catch {
      // Unreadable row: ignore it and use the default for that event
    }
  });

  const preferences = {};
  EVENTS.forEach((event) => {
    const choice = saved[event.key] || event.defaults;
    preferences[event.id] = {
      app: event.available.app ? choice.app : null,
      email: event.available.email ? choice.email : null,
    };
  });
  return preferences;
};

// Use this anywhere the backend needs to tell an owner something.
//   await notifyOwner(ownerId, 'lowStock', { title: 'Low stock', message: 'Rice 2kg is below its reorder level.' });
// It checks the owner's choice: in the app (a notifications row), by email, both, or neither.
// Emails are only sent once the owner's email is verified.
//
// Options:
//   type      notifications.NotificationType: one of 'stock','quotes','system','requests','orders'.
//             Defaults to the event's own type.
//   storeId   the store the notification is about (saved when the table has a store column)
//   channels  limits which channels may be used, e.g. ['app']
//   always    channels that are sent whatever the owner chose, e.g. ['app']
//             (a mandatory event always sends both)
const notifyOwner = async (
  ownerId,
  eventId,
  { title, message, type, storeId, channels = ['app', 'email'], always = [] }
) => {
  const event = EVENTS.find((e) => e.id === eventId);
  if (!event) throw new Error(`Unknown owner notification event: ${eventId}`);

  const preferences = (await loadOwnerPreferences(ownerId))[eventId];
  const forced = event.mandatory ? ['app', 'email'] : always;
  const shouldSend = (channel) =>
    channels.includes(channel) && (forced.includes(channel) || preferences[channel] === true);

  const result = { app: false, email: false };

  if (shouldSend('app')) {
    const { ownerColumn, storeColumn } = await getNotificationColumns();

    const columns = [`\`${ownerColumn}\``, 'Title', 'Message', 'NotificationType', 'IsRead'];
    const values = [ownerId, String(title).slice(0, 150), message, type || event.type, 0];
    if (storeColumn && storeId) {
      columns.push(`\`${storeColumn}\``);
      values.push(storeId);
    }

    await pool.query(
      `INSERT INTO notifications (${columns.join(', ')})
       VALUES (${columns.map(() => '?').join(', ')})`,
      values
    );
    result.app = true;
  }

  if (shouldSend('email')) {
    const [owners] = await pool.query(
      'SELECT Email, IsEmailVerified FROM owner WHERE OwnerID = ?',
      [ownerId]
    );
    if (owners.length > 0 && owners[0].IsEmailVerified) {
      try {
        await sendEmail(owners[0].Email, title, message);
        result.email = true;
      } catch (err) {
        console.error('notifyOwner email failed:', err.message);
      }
    }
  }

  return result;
};

// ---------------------------------------------------------------------------
// Low stock
// ---------------------------------------------------------------------------

const lowStockText = (row, storeName) => ({
  title: `Low stock: ${row.ProductName} (${storeName})`.slice(0, 150),
  message: `${row.ProductName} at ${storeName} is running low: ${row.Quantity} left (reorder level ${row.ReorderLevel}).`,
});

// Has this owner already got a low-stock notification with this title?
// unreadOnly = true only looks at unread ones.
const hasLowStockNotification = async (ownerId, title, unreadOnly) => {
  const { ownerColumn } = await getNotificationColumns();
  const [rows] = await pool.query(
    `SELECT 1 FROM notifications
      WHERE \`${ownerColumn}\` = ? AND NotificationType = ? AND Title = ?
      ${unreadOnly ? 'AND IsRead = 0' : ''}
      LIMIT 1`,
    [ownerId, LOW_STOCK_TYPE, title]
  );
  return rows.length > 0;
};

// Call this AFTER a stock change was saved.
// quantitiesBefore = [{ productId, before }] where before is the quantity before the change.
// A notification is only sent when the change takes a product from above its
// reorder level down to (or below) it, and the owner has no unread one for it already.
const notifyLowStockCrossings = async (storeId, quantitiesBefore) => {
  const beforeOf = new Map(
    quantitiesBefore.map((q) => [Number(q.productId), Number(q.before)])
  );
  if (beforeOf.size === 0) return;

  const [stores] = await pool.query(
    'SELECT OwnerID, StoreName FROM stores WHERE StoreID = ?',
    [storeId]
  );
  if (stores.length === 0) return;
  const { OwnerID: ownerId, StoreName: storeName } = stores[0];

  const [rows] = await pool.query(
    `SELECT i.ProductID, p.ProductName, i.Quantity, i.ReorderLevel
       FROM inventory i
       JOIN products p ON p.ProductID = i.ProductID
      WHERE i.StoreID = ? AND i.ProductID IN (?)`,
    [storeId, [...beforeOf.keys()]]
  );

  for (const row of rows) {
    const crossed =
      beforeOf.get(row.ProductID) > row.ReorderLevel && row.Quantity <= row.ReorderLevel;
    if (!crossed) continue;

    const { title, message } = lowStockText(row, storeName);
    if (await hasLowStockNotification(ownerId, title, true)) continue;

    await notifyOwner(ownerId, 'lowStock', { title, message });
  }
};

// Catch-up for products that were already low before this feature existed.
// Called when the owner opens Notifications. It only adds in-app notifications (never emails),
// and only for products that have never had a low-stock notification, so it never repeats.
const syncLowStockNotifications = async (ownerId) => {
  const [rows] = await pool.query(
    `SELECT s.StoreName, p.ProductName, i.Quantity, i.ReorderLevel
       FROM inventory i
       JOIN stores s ON s.StoreID = i.StoreID
       JOIN products p ON p.ProductID = i.ProductID
      WHERE s.OwnerID = ? AND s.Status = 'Approved' AND i.Quantity <= i.ReorderLevel`,
    [ownerId]
  );

  for (const row of rows) {
    const { title, message } = lowStockText(row, row.StoreName);
    if (await hasLowStockNotification(ownerId, title, false)) continue;

    await notifyOwner(ownerId, 'lowStock', { title, message, channels: ['app'] });
  }
};

module.exports = {
  EVENTS,
  SETTING_PREFIX,
  SETTING_TYPE,
  getNotificationColumns,
  loadOwnerPreferences,
  notifyOwner,
  notifyLowStockCrossings,
  syncLowStockNotifications,
};