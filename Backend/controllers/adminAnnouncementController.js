const db = require('../config/db');
const { sendEmail } = require('../config/email');

// notifications.NotificationType is an ENUM('stock','quotes','system','requests','orders'),
// so announcements are stored as 'system' rows whose title starts with a prefix:
//   TITLE_PREFIX       shown in the app (the user sees it under Notifications)
//   EMAIL_ONLY_PREFIX  "Show in the app" was unticked: the rows only record that the
//                      announcement was sent. They are saved as already read, and the
//                      notification lists hide them (notificationController.js and
//                      supplierNotificationController.js).
const NOTIFICATION_TYPE = 'system';
const TITLE_PREFIX = 'Announcement: ';
const EMAIL_ONLY_PREFIX = 'Announcement (email): ';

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

// The longer prefix decides the limit, so a title fits in notifications.Title (150) either way
const TITLE_MAX = 150 - Math.max(TITLE_PREFIX.length, EMAIL_ONLY_PREFIX.length);
const MESSAGE_MAX = 1000;
const LIST_LIMIT = 100;

const CHANNELS_ERROR = 'Choose at least one: show in the app or send by email.';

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

const isEmailOnlyTitle = (title) => String(title).startsWith(EMAIL_ONLY_PREFIX);

const stripPrefix = (title) => {
  const text = String(title);
  if (text.startsWith(EMAIL_ONLY_PREFIX)) return text.slice(EMAIL_ONLY_PREFIX.length);
  if (text.startsWith(TITLE_PREFIX)) return text.slice(TITLE_PREFIX.length);
  return text;
};

// ---------------------------------------------------------------------------
// Email
// ---------------------------------------------------------------------------

// Active users in the audience whose email address is verified
const loadEmailRecipients = async (types) => {
  const emails = new Set();
  for (const t of types) {
    const [rows] = await db.query(
      `SELECT Email FROM ${SOURCES[t].table}
        WHERE IsActive = 1 AND IsEmailVerified = 1 AND Email IS NOT NULL`
    );
    rows.forEach((r) => {
      const email = String(r.Email).trim().toLowerCase();
      if (email) emails.add(email);
    });
  }
  return [...emails];
};

// Sends one email at a time after the response has gone back to the admin,
// so a long list never makes the page wait. A failed address is logged and skipped.
const sendEmailsInBackground = (emails, subject, text) => {
  setImmediate(async () => {
    let sent = 0;
    for (const to of emails) {
      try {
        await sendEmail(to, subject, text);
        sent += 1;
      } catch (err) {
        console.error('ANNOUNCEMENT EMAIL FAILED for', to, '-', err.message);
      }
    }
    console.log(`Announcement emails sent: ${sent} of ${emails.length}`);
  });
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
        WHERE n.${c.type} = ? AND (n.${c.title} LIKE ? OR n.${c.title} LIKE ?)
        GROUP BY ${groupBy.join(', ')}
        ORDER BY ${c.createdAt ? `n.${c.createdAt} DESC` : 'recipients DESC'}
        LIMIT ?`,
      [NOTIFICATION_TYPE, `${TITLE_PREFIX}%`, `${EMAIL_ONLY_PREFIX}%`, LIST_LIMIT]
    );

    const announcements = rows.map((r, index) => ({
      id:         `${index}-${r.sentAt ? new Date(r.sentAt).getTime() : index}`,
      title:      stripPrefix(r.title),
      message:    r.message,
      audience:   audienceLabel(r),
      sentAt:     r.sentAt || null,
      recipients: Number(r.recipients) || 0,
      emailOnly:  isEmailOnlyTitle(r.title),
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
// Body: { title, message, audience: 'All users' | 'Store owners' | 'Store staff' | 'Suppliers',
//         showInApp: boolean, sendEmail: boolean }
exports.createAnnouncement = async (req, res) => {
  let conn;
  try {
    const body = req.body || {};
    const title = String(body.title || '').trim();
    const message = String(body.message || '').trim();
    const audienceKey = String(body.audience || '').trim();

    // Show in the app is on unless it is explicitly turned off; email is off unless turned on
    const showInApp = body.showInApp === undefined ? true : body.showInApp === true;
    const sendByEmail = body.sendEmail === true;

    const errors = {};
    if (!title) errors.title = 'Enter a title.';
    else if (title.length > TITLE_MAX) errors.title = `The title can be at most ${TITLE_MAX} characters.`;

    if (!message) errors.message = 'Enter a message.';
    else if (message.length > MESSAGE_MAX) errors.message = `The message can be at most ${MESSAGE_MAX} characters.`;

    const audienceTypes = Object.prototype.hasOwnProperty.call(AUDIENCES, audienceKey)
      ? AUDIENCES[audienceKey]
      : null;
    if (!audienceTypes) errors.audience = 'Choose who should receive this announcement.';

    if (!showInApp && !sendByEmail) errors.channels = CHANNELS_ERROR;

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({ message: 'Validation failed.', errors });
    }

    const c = await getColumns();
    const types = audienceTypes.filter((t) => c[t]);
    if (types.length === 0) {
      return res.status(500).json({ message: 'Notifications cannot be sent to this audience.' });
    }

    const prefix = showInApp ? TITLE_PREFIX : EMAIL_ONLY_PREFIX;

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
        // Email-only rows are only a record, so they are saved as already read
        values.push(showInApp ? '0' : '1');
      }
      if (c.createdAt) {
        columns.push(c.createdAt);
        values.push('@announcement_ts');
      }

      const [result] = await conn.query(
        `INSERT INTO notifications (${columns.join(', ')})
         SELECT ${values.join(', ')} FROM ${source.table} x WHERE x.IsActive = 1`,
        [`${prefix}${title}`, message, NOTIFICATION_TYPE]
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

    // Emails go out after the announcement is saved, and never undo it
    let emailsQueued = 0;
    if (sendByEmail) {
      try {
        const emails = await loadEmailRecipients(types);
        emailsQueued = emails.length;
        if (emailsQueued > 0) sendEmailsInBackground(emails, title, message);
      } catch (emailErr) {
        console.error('ADMIN ANNOUNCEMENT EMAIL LIST ERROR:', emailErr);
      }
    }

    return res.status(201).json({
      message: 'Announcement sent.',
      recipients: totalRecipients,
      inApp: showInApp,
      emailsQueued,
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