const db = require('../config/db');

const pool = typeof db.promise === 'function' ? db.promise() : db;
const AUDIENCES = ['All users', 'Store owners', 'Store staff', 'Suppliers'];
const MAX_MESSAGE_LENGTH = 5000;

const formatAnnouncement = (row) => ({
  id: row.AnnouncementID,
  title: row.Title,
  message: row.Message,
  audience: row.Audience,
  sent: row.CreatedAt,
  showInApp: Boolean(row.ShowInApp),
  sendByEmail: Boolean(row.SendByEmail),
});

exports.listAnnouncements = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT AnnouncementID, Title, Message, Audience, ShowInApp, SendByEmail, CreatedAt
         FROM announcements
        ORDER BY CreatedAt DESC, AnnouncementID DESC
        LIMIT 100`
    );
    return res.json(rows.map(formatAnnouncement));
  } catch (error) {
    console.error('LIST ANNOUNCEMENTS ERROR:', error);
    return res.status(500).json({ message: 'Could not load announcements.' });
  }
};

exports.createAnnouncement = async (req, res) => {
  const body = req.body || {};
  const title = String(body.title || '').trim();
  const message = String(body.message || '').trim();
  const audience = String(body.audience || '');
  const showInApp = body.showInApp;
  const sendByEmail = body.sendByEmail;

  if (!title || title.length > 191) {
    return res.status(400).json({ message: 'Title is required and must be 191 characters or fewer.' });
  }
  if (!message || message.length > MAX_MESSAGE_LENGTH) {
    return res.status(400).json({ message: `Message is required and must be ${MAX_MESSAGE_LENGTH} characters or fewer.` });
  }
  if (!AUDIENCES.includes(audience)) {
    return res.status(400).json({ message: 'Choose a valid announcement audience.' });
  }
  if (typeof showInApp !== 'boolean' || typeof sendByEmail !== 'boolean') {
    return res.status(400).json({ message: 'Choose valid announcement delivery options.' });
  }
  if (!showInApp && !sendByEmail) {
    return res.status(400).json({ message: 'Choose at least one delivery method.' });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [result] = await connection.query(
      `INSERT INTO announcements
         (AdminID, Title, Message, Audience, ShowInApp, SendByEmail)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [req.user.id, title, message, audience, showInApp, sendByEmail]
    );
    const announcementId = result.insertId;

    if (showInApp) {
      const includeOwners = audience === 'All users' || audience === 'Store owners';
      const includeStaff = audience === 'All users' || audience === 'Store staff';
      const includeSuppliers = audience === 'All users' || audience === 'Suppliers';

      if (includeOwners) {
        await connection.query(
          `INSERT INTO notifications
             (AnnouncementID, OwnerID, Title, Message, Type, NotificationType, IsRead)
           SELECT ?, OwnerID, ?, ?, 'system', 'ANNOUNCEMENT', FALSE
             FROM owner
            WHERE IsActive = TRUE`,
          [announcementId, title, message]
        );
      }

      if (includeStaff) {
        await connection.query(
          `INSERT INTO notifications
             (AnnouncementID, StoreID, StaffID, Title, Message, Type, NotificationType, IsRead)
           SELECT ?, su.StoreID, su.StaffID, ?, ?, 'system', 'ANNOUNCEMENT', FALSE
             FROM storeusers su
             JOIN staff sf ON sf.StaffID = su.StaffID
            WHERE su.IsActive = TRUE
              AND su.Status = 'Active'
              AND sf.IsActive = TRUE`,
          [announcementId, title, message]
        );
      }

      if (includeSuppliers) {
        await connection.query(
          `INSERT INTO notifications
             (AnnouncementID, SupplierID, Title, Message, Type, NotificationType, IsRead)
           SELECT ?, SupplierID, ?, ?, 'system', 'ANNOUNCEMENT', FALSE
             FROM supplier
            WHERE IsActive = TRUE`,
          [announcementId, title, message]
        );
      }
    }

    await connection.commit();
    return res.status(201).json({
      message: 'Announcement sent.',
      announcement: formatAnnouncement({
        AnnouncementID: announcementId,
        Title: title,
        Message: message,
        Audience: audience,
        ShowInApp: showInApp,
        SendByEmail: sendByEmail,
        CreatedAt: new Date(),
      }),
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error('CREATE ANNOUNCEMENT ROLLBACK ERROR:', rollbackError);
      }
    }
    console.error('CREATE ANNOUNCEMENT ERROR:', error);
    return res.status(500).json({ message: 'Could not send the announcement.' });
  } finally {
    if (connection) connection.release();
  }
};
