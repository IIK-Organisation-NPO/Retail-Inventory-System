const db = require('../config/db');

// notifications.NotificationType is an ENUM('stock','quotes','system','requests','orders'),
// so announcements are stored as 'system' rows whose title starts with TITLE_PREFIX.
const NOTIFICATION_TYPE = 'system';
const TITLE_PREFIX = 'Announcement: ';

const AUDIENCES = {
  'All users':    ['owner', 'staff', 'supplier'],
  'Store owners': ['owner'],
  'Store staff':  ['staff'],
  'Suppliers':    ['supplier'],
};

const AUDIENCE_NAMES = {
  owner:    'Store owners',
  staff:    'Store staff',
  supplier: 'Suppliers',
};

const SOURCES = {
  owner:    { table: 'owner',    idColumn: 'OwnerID' },
  staff:    { table: 'staff',    idColumn: 'StaffID' },
  supplier: { table: 'supplier', idColumn: 'SupplierID' },
};

const TITLE_MAX = 150 - TITLE_PREFIX.length;
const MESSAGE_MAX = 1000;
const LIST_LIMIT = 100;

// ---------------------------------------------------------------------------
// notifications column discovery (same approach as the audit log controller)
// ---------------------------------------------------------------------------
const normalize = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
const SAFE_NAME = /^[A-Za-z0-9_]+$/;

let columnsCache = null;

const getColumns = async () => {
  if (columnsCache) return columnsCache;

  const [rows] = await db.query('SHOW COLUMNS FROM notifications');
  const byKey = {};
  rows.forEach((r) => {
    if (SAFE_NAME.test(r.Field)) byKey[normalize(r.Field)] = r.Field;
  });

  const cols = {
    title:     byKey.title,
    message:   byKey.message,
    type:      byKey.notificationtype,
    isRead:    byKey.isread || null,
    createdAt: byKey.createdat || null,
    owner:     byKey.ownerid || null,
    staff:     byKey.staffid || null,
    supplier:  byKey.supplierid || null,
  };

  if (!cols.title || !cols.message || !cols.type) {
    throw new Error('notifications table is missing Title, Message or NotificationType.');
  }

  columnsCache = cols;
  console.log('notifications columns resolved:', cols);
  return cols;
};

// Works out the audience label from which recipient columns the rows use.
const audienceLabel = (r) => {
  const present = ['owner', 'staff', 'supplier'].filter((t) => Number(r[t]) > 0);
  if (present.length === 3) return 'All users';
  if (present.length === 0) return 'All users';
  return present.map((t) => AUDIENCE_NAMES[t]).join(', ');
};

// GET /api/admin/announcements
exports.listAnnouncements = async (req, res) => {
  try {
    const c = await getColumns();

    const countFor = (type) =>
      c[type]
        ? `SUM(CASE WHEN n.${c[type]} IS NOT NULL THEN 1 ELSE 0 END)`
        : '0';

    const sentAt = c.createdAt ? `n.${c.createdAt}` : 'NULL';
    const groupBy = [`n.${c.title}`, `n.${c.message}`];
    if (c.createdAt) groupBy.push(`n.${c.createdAt}`);

    const [rows] = await db.query(
      `SELECT n.${c.title}   AS title,
              n.${c.message} AS message,
              ${sentAt}      AS sentAt,
              COUNT(*)       AS recipients,
              ${countFor('owner')}    AS owner,
              ${countFor('staff')}    AS staff,
              ${countFor('supplier')} AS supplier
         FROM notifications n
        WHERE n.${c.type} = ? AND n.${c.title} LIKE ?
        GROUP BY ${groupBy.join(', ')}
        ORDER BY ${c.createdAt ? `n.${c.createdAt} DESC` : 'recipients DESC'}
        LIMIT ?`,
      [NOTIFICATION_TYPE, `${TITLE_PREFIX}%`, LIST_LIMIT]
    );

    const announcements = rows.map((r, index) => ({
      id:         `${index}-${r.sentAt ? new Date(r.sentAt).getTime() : index}`,
      title:      String(r.title).slice(TITLE_PREFIX.length),
      message:    r.message,
      audience:   audienceLabel(r),
      sentAt:     r.sentAt || null,
      recipients: Number(r.recipients) || 0,
    }));

    return res.status(200).json({ announcements });
  } catch (err) {
    console.error('ADMIN LIST ANNOUNCEMENTS ERROR:', err);
    return res.status(500).json({
      message: 'Server error.',
      debug: err && err.message,
      debugCode: err && err.code,
      debugSql: err && err.sql,
    });
  }
};

// POST /api/admin/announcements
// Body: { title, message, audience: 'All users' | 'Store owners' | 'Store staff' | 'Suppliers' }
exports.createAnnouncement = async (req, res) => {
  let conn;
  try {
    const title = String((req.body && req.body.title) || '').trim();
    const message = String((req.body && req.body.message) || '').trim();
    const audienceKey = String((req.body && req.body.audience) || '').trim();

    const errors = {};
    if (!title) errors.title = 'Enter a title.';
    else if (title.length > TITLE_MAX) errors.title = `The title can be at most ${TITLE_MAX} characters.`;

    if (!message) errors.message = 'Enter a message.';
    else if (message.length > MESSAGE_MAX) errors.message = `The message can be at most ${MESSAGE_MAX} characters.`;

    const audienceTypes = Object.prototype.hasOwnProperty.call(AUDIENCES, audienceKey)
      ? AUDIENCES[audienceKey]
      : null;
    if (!audienceTypes) errors.audience = 'Choose who should receive this announcement.';

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({ message: 'Validation failed.', errors });
    }

    const c = await getColumns();
    const types = audienceTypes.filter((t) => c[t]);
    if (types.length === 0) {
      return res.status(500).json({ message: 'Notifications cannot be sent to this audience.' });
    }

    conn = await db.getConnection();
    await conn.beginTransaction();

    // One timestamp for every row so the rows group back into one announcement.
    await conn.query('SET @announcement_ts = NOW()');

    let totalRecipients = 0;
    for (const t of types) {
      const source = SOURCES[t];
      const columns = [c[t], c.title, c.message, c.type];
      const values = [`x.${source.idColumn}`, '?', '?', '?'];
      if (c.isRead) {
        columns.push(c.isRead);
        values.push('0');
      }
      if (c.createdAt) {
        columns.push(c.createdAt);
        values.push('@announcement_ts');
      }

      const [result] = await conn.query(
        `INSERT INTO notifications (${columns.join(', ')})
         SELECT ${values.join(', ')} FROM ${source.table} x WHERE x.IsActive = 1`,
        [`${TITLE_PREFIX}${title}`, message, NOTIFICATION_TYPE]
      );
      totalRecipients += Number(result.affectedRows) || 0;
    }

    if (totalRecipients === 0) {
      await conn.rollback();
      return res.status(400).json({
        message: 'Validation failed.',
        errors: { audience: 'There are no active users in this audience.' },
      });
    }

    await conn.commit();

    return res.status(201).json({
      message: 'Announcement sent.',
      recipients: totalRecipients,
    });
  } catch (err) {
    if (conn) {
      try {
        await conn.rollback();
      } catch (rollbackErr) {
        console.error('ADMIN CREATE ANNOUNCEMENT ROLLBACK ERROR:', rollbackErr);
      }
    }
    console.error('ADMIN CREATE ANNOUNCEMENT ERROR:', err);
    return res.status(500).json({
      message: 'Server error.',
      debug: err && err.message,
      debugCode: err && err.code,
      debugSql: err && err.sql,
    });
  } finally {
    if (conn) conn.release();
  }
};