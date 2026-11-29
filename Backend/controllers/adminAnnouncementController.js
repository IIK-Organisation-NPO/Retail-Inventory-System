const db = require('../config/db');
const sendOTPEmail = require('../config/email');
const sendAnnouncementEmail = sendOTPEmail.sendAnnouncementEmail;

// GET /api/admin/announcements
exports.getAnnouncements = async (req, res) => {
  try {
    const [announcements] = await db.query(
      'SELECT * FROM Announcements ORDER BY CreatedAt DESC'
    );

    // Format date for the frontend
    const formatted = announcements.map(a => ({
      id: a.AnnouncementID,
      title: a.Title,
      message: a.Message,
      audience: a.Audience,
      showInApp: !!a.ShowInApp,
      sendByEmail: !!a.SendByEmail,
      sent: new Date(a.CreatedAt).toLocaleString("en-GB", {
        day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'
      }).replace(',', ',')
    }));

    res.status(200).json(formatted);
  } catch (error) {
    console.error("GET ANNOUNCEMENTS ERROR:", error);
    res.status(500).json({ message: "Database error" });
  }
};

// POST /api/admin/announcements
exports.createAnnouncement = async (req, res) => {
  const { title, message, audience, showInApp, sendByEmail } = req.body;
  const audiences = ['All users', 'Store owners', 'Store staff', 'Suppliers'];
  const cleanTitle = typeof title === 'string' ? title.trim() : '';
  const cleanMessage = typeof message === 'string' ? message.trim() : '';

  if (!cleanTitle || !cleanMessage) {
    return res.status(400).json({ message: "Title and message are required." });
  }
  if (cleanTitle.length > 100) {
    return res.status(400).json({ message: "Announcement titles must be 100 characters or fewer." });
  }
  if (cleanMessage.length > 255) {
    return res.status(400).json({ message: "Announcement messages must be 255 characters or fewer." });
  }
  if (!audiences.includes(audience)) {
    return res.status(400).json({ message: "Choose a valid announcement audience." });
  }
  if (typeof showInApp !== 'boolean' || typeof sendByEmail !== 'boolean') {
    return res.status(400).json({ message: "Choose valid announcement delivery options." });
  }
  if (!showInApp && !sendByEmail) {
    return res.status(400).json({ message: "Choose at least one delivery method." });
  }

  let connection;
  try {
    const users = [];
    if (audience === 'All users' || audience === 'Store owners') {
      const [owners] = await db.query(
        'SELECT OwnerID AS id, Email AS email FROM Owner WHERE IsActive = 1'
      );
      users.push(...owners.map((user) => ({ ...user, role: 'OWNER' })));
    }
    if (audience === 'All users' || audience === 'Store staff') {
      const [staff] = await db.query(
        `SELECT su.StaffID AS id, su.StoreID AS storeId, s.Email AS email
           FROM StoreUsers su
           JOIN Staff s ON s.StaffID = su.StaffID
          WHERE s.IsActive = 1 AND su.IsActive = 1 AND su.Status = 'Active'`
      );
      users.push(...staff.map((user) => ({ ...user, role: 'STAFF' })));
    }
    if (audience === 'All users' || audience === 'Suppliers') {
      const [suppliers] = await db.query(
        'SELECT SupplierID AS id, Email AS email FROM Supplier WHERE IsActive = 1'
      );
      users.push(...suppliers.map((user) => ({ ...user, role: 'SUPPLIER' })));
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    await connection.query(
      `INSERT INTO Announcements (Title, Message, Audience, ShowInApp, SendByEmail) 
       VALUES (?, ?, ?, ?, ?)`,
      [cleanTitle, cleanMessage, audience, showInApp, sendByEmail]
    );

    if (showInApp && users.length > 0) {
      const notificationValues = users.map((user) => [
        user.role === 'OWNER' ? user.id : null,
        user.role === 'STAFF' ? user.id : null,
        user.role === 'SUPPLIER' ? user.id : null,
        user.role === 'STAFF' ? user.storeId : null,
        'system',
        cleanTitle,
        cleanMessage,
      ]);
      await connection.query(
        `INSERT INTO Notifications (OwnerID, StaffID, SupplierID, StoreID, Type, Title, Message) VALUES ?`,
        [notificationValues]
      );
    }

    await connection.commit();
    connection.release();
    connection = null;

    let emailSent = 0;
    let emailFailed = 0;
    if (sendByEmail) {
      const recipients = [...new Set(
        users.map((user) => String(user.email || '').trim()).filter(Boolean)
      )];
      const results = await Promise.allSettled(
        recipients.map((email) => sendAnnouncementEmail(email, cleanTitle, cleanMessage))
      );
      emailSent = results.filter((result) => result.status === 'fulfilled').length;
      emailFailed = results.length - emailSent;
      if (emailFailed > 0) {
        console.error(`Announcement email delivery: ${emailSent} sent, ${emailFailed} failed.`);
      }
    }

    const notificationRecipients = showInApp ? users.length : 0;
    const emailRecipients = sendByEmail
      ? new Set(users.map((user) => String(user.email || '').trim()).filter(Boolean)).size
      : 0;
    const deliverySummary = [];
    if (showInApp) deliverySummary.push(`${notificationRecipients} in-app notification(s) created`);
    if (sendByEmail) deliverySummary.push(`${emailSent}/${emailRecipients} email(s) delivered`);
    return res.status(201).json({
      message: `Announcement ${emailFailed ? 'saved with delivery issues' : 'sent'}: ${deliverySummary.join(', ')}${emailFailed ? `; ${emailFailed} email(s) could not be delivered.` : '.'}`,
      notificationRecipients,
      emailSent,
      emailFailed,
      emailRecipients,
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("ROLLBACK ANNOUNCEMENT ERROR:", rollbackError);
      } finally {
        connection.release();
      }
    }
    console.error("CREATE ANNOUNCEMENT ERROR:", error);
    res.status(500).json({ message: "Failed to send announcement." });
  }
};