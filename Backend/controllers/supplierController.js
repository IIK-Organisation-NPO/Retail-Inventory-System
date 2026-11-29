const db = require('../config/db');
const bcrypt = require('bcryptjs');
const sendOTPEmail = require('../config/email');
const cipcService = require('../services/cipcService');
const {
  validateSupplierProfileUpdate,
  validateCompanyProfileBody,
} = require('../validators/supplierValidator');

const generateOTP = () =>
  Math.floor(100000 + Math.random() * 900000).toString();

// ==========================================
// DASHBOARD & ORDERS
// ==========================================

// GET /api/supplier/dashboard
exports.getDashboard = async (req, res) => {
  try {
    const supplierId = req.user && req.user.id;
    const role = req.user && req.user.role;

    if (role !== 'SUPPLIER') {
      return res.status(403).json({ message: 'Access denied. Supplier role required.' });
    }

    if (supplierId === undefined || supplierId === null) {
      return res.status(401).json({ message: 'Invalid token. Please log in again.' });
    }

    const [[profile]] = await db.query(
      `SELECT SupplierID, CompanyName, Name, Surname, Email, MobileNumber,
              IsActive, IsEmailVerified, CreatedAt
         FROM supplier
        WHERE SupplierID = ?`,
      [supplierId]
    );

    if (!profile) {
      return res.status(404).json({ message: 'Supplier profile not found.' });
    }

    let quoteStats = {
      totalQuotes: 0, pendingQuotes: 0, acceptedQuotes: 0, rejectedQuotes: 0, acceptedValue: 0,
    };
    let recentQuotes = [];

    try {
      const [[stats]] = await db.query(
        `SELECT
           COUNT(*)                                            AS totalQuotes,
           SUM(CASE WHEN Status = 'Pending'  THEN 1 ELSE 0 END) AS pendingQuotes,
           SUM(CASE WHEN Status = 'Accepted' THEN 1 ELSE 0 END) AS acceptedQuotes,
           SUM(CASE WHEN Status = 'Rejected' THEN 1 ELSE 0 END) AS rejectedQuotes,
           COALESCE(SUM(CASE WHEN Status = 'Accepted' THEN TotalAmount END), 0) AS acceptedValue
         FROM SupplierQuotes
         WHERE SupplierID = ?`,
        [supplierId]
      );
      if (stats) quoteStats = stats;

      const [rows] = await db.query(
        `SELECT QuoteID, RequestID, QuoteDate, TotalAmount, Status
           FROM SupplierQuotes
          WHERE SupplierID = ?
          ORDER BY QuoteDate DESC
          LIMIT 5`,
        [supplierId]
      );
      recentQuotes = rows;
    } catch (quoteErr) {
      console.error('SUPPLIER DASHBOARD QUOTES ERROR:', quoteErr);
    }

    return res.status(200).json({
      supplier: {
        id: profile.SupplierID,
        companyName: profile.CompanyName,
        contactName: `${profile.Name} ${profile.Surname}`.trim(),
        email: profile.Email,
        mobileNumber: profile.MobileNumber,
        isActive: !!profile.IsActive,
        isEmailVerified: !!profile.IsEmailVerified,
        memberSince: profile.CreatedAt,
      },
      stats: {
        totalQuotes: Number(quoteStats.totalQuotes) || 0,
        pendingQuotes: Number(quoteStats.pendingQuotes) || 0,
        acceptedQuotes: Number(quoteStats.acceptedQuotes) || 0,
        rejectedQuotes: Number(quoteStats.rejectedQuotes) || 0,
        acceptedValue: Number(quoteStats.acceptedValue) || 0,
      },
      recentQuotes,
    });
  } catch (err) {
    console.error('SUPPLIER DASHBOARD ERROR:', err);
    return res.status(500).json({ message: 'Server error.', debug: err.message });
  }
};

// GET /api/supplier/orders
exports.getOrders = async (req, res) => {
  try {
    const supplierId = req.user.id;

    const [orders] = await db.query(
      `SELECT po.PurchaseOrderID AS id,
              p.ProductName AS product,
              ad.TotalQuantity AS quantity,
              ad.UnitOfMeasure AS unitOfMeasure,
              po.DueDate AS deliverBy,
              po.Status AS status
         FROM PurchaseOrders po
         LEFT JOIN AggregatedDemand ad ON ad.Demand_id = po.Demand_id
         LEFT JOIN Products p ON p.ProductID = ad.Product_id
        WHERE po.SupplierID = ?
        ORDER BY po.CreatedAt DESC, po.PurchaseOrderID DESC`,
      [supplierId]
    );

    return res.status(200).json(orders);
  } catch (err) {
    console.error('SUPPLIER ORDERS ERROR:', err);
    return res.status(500).json({ message: 'Could not load supplier orders.' });
  }
};

// ==========================================
// PROFILE & PASSWORD
// ==========================================

// GET /api/supplier/profile
exports.getProfile = async (req, res) => {
  try {
    const [[profile]] = await db.query(
      `SELECT SupplierID, CompanyName, Name, Surname, Email, MobileNumber,
              IsActive, IsEmailVerified, CreatedAt
         FROM supplier WHERE SupplierID = ?`,
      [req.user.id]
    );

    if (!profile) return res.status(404).json({ message: 'Supplier profile not found.' });

    return res.status(200).json({
      SupplierID: profile.SupplierID,
      CompanyName: profile.CompanyName,
      Name: profile.Name,
      Surname: profile.Surname,
      Email: profile.Email,
      MobileNumber: profile.MobileNumber,
      IsActive: !!profile.IsActive,
      IsEmailVerified: !!profile.IsEmailVerified,
      CreatedAt: profile.CreatedAt,
    });
  } catch (err) {
    console.error('SUPPLIER GET PROFILE ERROR:', err);
    return res.status(500).json({ message: 'Server error.' });
  }
};

// PUT /api/supplier/profile
exports.updateProfile = async (req, res) => {
  try {
    const supplierId = req.user.id;
    const { errors, cleaned } = validateSupplierProfileUpdate(req.body);
    if (Object.keys(errors).length > 0) return res.status(400).json({ message: 'Validation failed.', errors });

    const [[current]] = await db.query('SELECT Email, MobileNumber FROM supplier WHERE SupplierID = ?', [supplierId]);
    const emailChanged = String(current.Email).toLowerCase() !== cleaned.email;
    const mobileChanged = String(current.MobileNumber) !== cleaned.mobile;
    const uniquenessErrors = {};

    if (emailChanged) {
      const [taken] = await db.query('SELECT SupplierID FROM supplier WHERE Email = ? AND SupplierID <> ?', [cleaned.email, supplierId]);
      if (taken.length > 0) uniquenessErrors.email = 'This email is already used.';
    }
    if (mobileChanged) {
      const [taken] = await db.query('SELECT SupplierID FROM supplier WHERE MobileNumber = ? AND SupplierID <> ?', [cleaned.mobile, supplierId]);
      if (taken.length > 0) uniquenessErrors.mobile = 'This mobile number is already used.';
    }
    if (Object.keys(uniquenessErrors).length > 0) return res.status(409).json({ message: 'Validation failed.', errors: uniquenessErrors });

    if (!emailChanged) {
      await db.query(`UPDATE supplier SET CompanyName = ?, MobileNumber = ? WHERE SupplierID = ?`, [cleaned.companyName, cleaned.mobile, supplierId]);
      return res.status(200).json({ updated: true, requiresVerification: false, message: 'Profile updated successfully.' });
    }

    const otp = generateOTP();
    const expiry = new Date(Date.now() + 15 * 60000);

    await db.query(
      `UPDATE supplier SET CompanyName = ?, Email = ?, MobileNumber = ?, IsEmailVerified = 0, EmailOTP = ?, EmailOTPExpiry = ? WHERE SupplierID = ?`,
      [cleaned.companyName, cleaned.email, cleaned.mobile, otp, expiry, supplierId]
    );

    sendOTPEmail(cleaned.email, otp).catch((e) => console.error('SEND NEW EMAIL OTP ERROR:', e));

    return res.status(200).json({
      updated: true, requiresVerification: true, emailChanged: true, emailSent: true, email: cleaned.email,
      message: 'Email updated. We sent a 6-digit code to your new email.',
    });
  } catch (err) {
    console.error('SUPPLIER UPDATE PROFILE ERROR:', err);
    return res.status(500).json({ message: 'Server error.' });
  }
};

// POST /api/supplier/resend-email-otp
exports.resendEmailOTP = async (req, res) => {
  try {
    const [[row]] = await db.query('SELECT Email FROM supplier WHERE SupplierID = ?', [req.user.id]);
    if (!row || !row.Email) return res.status(404).json({ message: 'Supplier profile not found.' });

    const otp = generateOTP();
    const expiry = new Date(Date.now() + 15 * 60000);

    await db.query('UPDATE supplier SET EmailOTP = ?, EmailOTPExpiry = ? WHERE SupplierID = ?', [otp, expiry, req.user.id]);
    await sendOTPEmail(row.Email, otp);

    return res.status(200).json({ success: true, message: 'A new verification code has been sent.' });
  } catch (err) {
    console.error('SUPPLIER RESEND OTP ERROR:', err);
    return res.status(500).json({ message: 'Server error.' });
  }
};

// PUT /api/supplier/change-password
exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const [[row]] = await db.query('SELECT PasswordHash, IsActive FROM supplier WHERE SupplierID = ?', [req.user.id]);

    if (!row || !row.IsActive) return res.status(403).json({ message: 'Account is inactive or not found.' });
    if (!row.PasswordHash) return res.status(500).json({ message: 'Server error. Missing password hash.' });

    const matches = await bcrypt.compare(currentPassword, row.PasswordHash);
    if (!matches) return res.status(401).json({ message: 'Current password is incorrect.', errors: { currentPassword: 'Current password is incorrect.' } });

    const newHash = await bcrypt.hash(newPassword, 10);
    await db.query('UPDATE supplier SET PasswordHash = ? WHERE SupplierID = ?', [newHash, req.user.id]);

    return res.status(200).json({ success: true, message: 'Password updated successfully.' });
  } catch (err) {
    console.error('SUPPLIER CHANGE PASSWORD ERROR:', err);
    return res.status(500).json({ message: 'Server error.' });
  }
};

// ==========================================
// COMPANY PROFILE (JSON COLUMNS)
// ==========================================

const parseJsonColumn = (val, fallback) => {
  if (val == null) return fallback;
  if (Array.isArray(val)) return val;
  try { const parsed = JSON.parse(val); return Array.isArray(parsed) ? parsed : fallback; } catch { return fallback; }
};

// GET /api/supplier/company-profile
exports.getCompanyProfile = async (req, res) => {
  try {
    const [[row]] = await db.query(`SELECT CategoriesJSON, DeliveryAreasJSON, DepotsJSON FROM supplier WHERE SupplierID = ?`, [req.user.id]);
    if (!row) return res.status(404).json({ message: 'Supplier profile not found.' });

    return res.status(200).json({
      categories: parseJsonColumn(row.CategoriesJSON, []),
      deliveryAreas: parseJsonColumn(row.DeliveryAreasJSON, []),
      depots: parseJsonColumn(row.DepotsJSON, []),
    });
  } catch (err) {
    console.error('SUPPLIER GET COMPANY PROFILE ERROR:', err);
    return res.status(500).json({ message: 'Server error.' });
  }
};

// PUT /api/supplier/company-profile
exports.updateCompanyProfile = async (req, res) => {
  try {
    const { errors, cleaned } = validateCompanyProfileBody(req.body || {});
    if (Object.keys(errors).length > 0) return res.status(400).json({ message: 'Validation failed.', errors });

    const sets = [];
    const params = [];

    if (cleaned.categories !== undefined) { sets.push('CategoriesJSON = ?'); params.push(JSON.stringify(cleaned.categories)); }
    if (cleaned.deliveryAreas !== undefined) { sets.push('DeliveryAreasJSON = ?'); params.push(JSON.stringify(cleaned.deliveryAreas)); }
    if (cleaned.depots !== undefined) {
      const withIds = cleaned.depots.map((d) => ({ ...d, id: typeof d.id === 'number' ? d.id : Date.now() + Math.floor(Math.random() * 1000) }));
      sets.push('DepotsJSON = ?'); params.push(JSON.stringify(withIds));
    }

    if (sets.length === 0) return res.status(200).json({ message: 'Nothing to update.' });

    params.push(req.user.id);
    await db.query(`UPDATE supplier SET ${sets.join(', ')} WHERE SupplierID = ?`, params);

    const [[row]] = await db.query(`SELECT CategoriesJSON, DeliveryAreasJSON, DepotsJSON FROM supplier WHERE SupplierID = ?`, [req.user.id]);

    return res.status(200).json({
      message: 'Company profile saved.',
      categories: parseJsonColumn(row.CategoriesJSON, []),
      deliveryAreas: parseJsonColumn(row.DeliveryAreasJSON, []),
      depots: parseJsonColumn(row.DepotsJSON, []),
    });
  } catch (err) {
    console.error('SUPPLIER UPDATE COMPANY PROFILE ERROR:', err);
    return res.status(500).json({ message: 'Server error.' });
  }
};

// ==========================================
// CIPC & REGISTRATION
// ==========================================

// POST /api/supplier/verify-cipc
exports.verifyCipc = async (req, res) => {
  const { cipcNumber } = req.body;
  if (!cipcNumber || !cipcService.isValidRegNumber(cipcNumber)) {
    return res.status(400).json({ message: "Invalid CIPC format. Use YYYY/NNNNNN/NN." });
  }

  try {
    const company = await cipcService.lookupCompany(cipcNumber);
    if (!company) return res.status(404).json({ message: "Company not found in CIPC registry." });

    res.status(200).json({
      companyName: company.companyName,
      companyType: "Private Company",
      registrationDate: "Unknown",
      status: company.status,
      address: company.address,
    });
  } catch (error) {
    console.error("CIPC LOOKUP ERROR:", error);
    res.status(500).json({ message: "Failed to verify CIPC number." });
  }
};

// POST /api/supplier/register
exports.registerSupplier = async (req, res) => {
  const { companyName, contactPerson, contactMobile, contactEmail, categories, deliveryAreas } = req.body;
  const supplierId = req.user.id;
  const conn = await db.getConnection();

  try {
    await conn.beginTransaction();

    await conn.query(
      `UPDATE supplier 
       SET CompanyName = ?, Name = ?, MobileNumber = ?, Email = ?, 
           CategoriesJSON = ?, DeliveryAreasJSON = ?
       WHERE SupplierID = ?`,
      [companyName, contactPerson, contactMobile, contactEmail, JSON.stringify(categories || []), JSON.stringify(deliveryAreas || []), supplierId]
    );

    await conn.commit();
    res.status(200).json({ message: "Application submitted successfully." });

  } catch (error) {
    await conn.rollback();
    console.error("REGISTRATION ERROR:", error);
    res.status(500).json({ message: "Failed to submit application." });
  } finally {
    conn.release();
  }
};

// ==========================================
// DEMAND REQUESTS & QUOTATIONS
// ==========================================

// GET /api/supplier/demand-requests
exports.getDemandRequests = async (req, res) => {
  const supplierId = req.user.id;
  try {
    const [requests] = await db.query(`
      SELECT 
        ad.Demand_id AS id,
        p.ProductName AS product,
        c.CategoryName AS category,
        ad.TotalQuantity AS units,
        ad.UnitOfMeasure AS unit,
        ad.ClosingDate AS closesOn,
        ad.Status,
        sq.QuoteID AS hasQuotedId
      FROM AggregatedDemand ad
      JOIN Products p ON ad.Product_id = p.ProductID
      LEFT JOIN Category c ON p.CategoryID = c.CategoryID
      LEFT JOIN SupplierQuotes sq ON sq.RequestID = ad.Demand_id AND sq.SupplierID = ?
      WHERE ad.Status = 'Open' OR ad.Status IS NULL
      ORDER BY ad.ClosingDate ASC
    `, [supplierId]);

    const formatted = requests.map(r => ({
      ...r,
      hasQuoted: !!r.hasQuotedId, // True if they already submitted a quote
      demand: `${r.units} ${r.unit || "units"}`,
      closes: r.closesOn ? new Date(r.closesOn).toLocaleDateString("en-GB", { weekday: 'short', day: 'numeric', month: 'short' }) : "No deadline",
      stores: 1, // Placeholder
      area: "Regional" // Placeholder
    }));

    res.status(200).json(formatted);
  } catch (error) {
    console.error("GET DEMAND REQUESTS ERROR:", error);
    res.status(500).json({ message: "Database error" });
  }
};

// POST /api/supplier/quotes
exports.submitQuote = async (req, res) => {
  const { requestId, unitPrice, quantity, deliveryDate, minimumOrder, notes } = req.body;
  const supplierId = req.user.id;

  if (!requestId || !unitPrice || !quantity) {
    return res.status(400).json({ message: "Missing required quote details." });
  }

  const totalAmount = Number(unitPrice) * Number(quantity);

  try {
    await db.query(
      `INSERT INTO SupplierQuotes 
        (SupplierID, RequestID, UnitPrice, QuantitySupplied, DeliveryDate, MinimumOrder, Notes, TotalAmount, Status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pending')`,
      [supplierId, requestId, unitPrice, quantity, deliveryDate, minimumOrder, notes, totalAmount]
    );

    res.status(201).json({ message: "Quote submitted successfully" });
  } catch (error) {
    console.error("SUBMIT QUOTE ERROR:", error);
    res.status(500).json({ message: "Database error" });
  }
};

// GET /api/supplier/quotations
exports.getMyQuotes = async (req, res) => {
  const supplierId = req.user.id;
  try {
    const [quotes] = await db.query(`
      SELECT 
        q.QuoteID AS id,
        p.ProductName AS product,
        q.UnitPrice AS unitPrice,
        q.QuantitySupplied AS quantity,
        q.DeliveryDate AS delivery,
        q.Status AS status
      FROM SupplierQuotes q
      JOIN AggregatedDemand ad ON q.RequestID = ad.Demand_id
      JOIN Products p ON ad.Product_id = p.ProductID
      WHERE q.SupplierID = ?
      ORDER BY q.QuoteDate DESC
    `, [supplierId]);

    const formatted = quotes.map(q => ({
      ...q,
      id: `Q-${String(q.id).padStart(3, '0')}`,
      unitPrice: `R${Number(q.unitPrice).toFixed(2)}`,
      delivery: q.delivery ? new Date(q.delivery).toLocaleDateString("en-GB", { day: '2-digit', month: 'short' }) : "—"
    }));

    res.status(200).json(formatted);
  } catch (error) {
    console.error("GET MY QUOTES ERROR:", error);
    res.status(500).json({ message: "Database error" });
  }
};

// ==========================================
// NOTIFICATIONS
// ==========================================

// GET /api/supplier/notifications
exports.getNotifications = async (req, res) => {
  const supplierId = req.user.id;
  try {
    const [notifications] = await db.query(
      `SELECT NotificationID AS id, Type AS category, Title AS title, 
              Message AS message, IsRead AS isRead, CreatedAt AS createdAt
       FROM Notifications 
       WHERE SupplierID = ? 
       ORDER BY CreatedAt DESC`,
      [supplierId]
    );

    // Format the data for the frontend
    const formatted = notifications.map(n => {
      // Map 'quotes' to 'orders', and 'stock' to 'requests' so frontend filters work
      let frontendCategory = n.category;
      if (n.category === 'quotes') frontendCategory = 'orders'; 
      if (n.category === 'stock') frontendCategory = 'requests';

      return {
        ...n,
        category: frontendCategory,
        read: !!n.isRead,
        time: new Date(n.createdAt).toLocaleString("en-GB", { 
          day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' 
        }).replace(',', ',')
      };
    });

    res.status(200).json(formatted);
  } catch (error) {
    console.error("GET NOTIFICATIONS ERROR:", error);
    res.status(500).json({ message: "Database error" });
  }
};

// PUT /api/supplier/notifications/:id/read
exports.markNotificationAsRead = async (req, res) => {
  const { id } = req.params;
  const supplierId = req.user.id;

  try {
    await db.query(
      `UPDATE Notifications SET IsRead = TRUE 
       WHERE NotificationID = ? AND SupplierID = ?`,
      [id, supplierId]
    );
    res.status(200).json({ message: "Notification marked as read" });
  } catch (error) {
    console.error("MARK NOTIFICATION READ ERROR:", error);
    res.status(500).json({ message: "Database error" });
  }
};

// PUT /api/supplier/notifications/read-all
exports.markAllNotificationsAsRead = async (req, res) => {
  const supplierId = req.user.id;

  try {
    await db.query(
      `UPDATE Notifications SET IsRead = TRUE 
       WHERE SupplierID = ?`,
      [supplierId]
    );
    res.status(200).json({ message: "All notifications marked as read" });
  } catch (error) {
    console.error("MARK ALL NOTIFICATIONS READ ERROR:", error);
    res.status(500).json({ message: "Database error" });
  }
};

// ==========================================
// SETTINGS / NOTIFICATION PREFERENCES
// ==========================================

const DEFAULT_PREFERENCES = [
  { event: "New demand request", inApp: true, email: true },
  { event: "Quotation accepted or declined", inApp: true, email: true },
  { event: "Order to confirm", inApp: true, email: true },
  { event: "System announcements", inApp: true, email: null },
];

// GET /api/supplier/settings
exports.getNotificationPreferences = async (req, res) => {
  try {
    const [[row]] = await db.query(
      'SELECT NotificationPreferencesJSON FROM supplier WHERE SupplierID = ?',
      [req.user.id]
    );

    if (!row) {
      return res.status(404).json({ message: 'Supplier not found' });
    }

    // If they haven't saved settings yet, return the defaults
    let preferences = row.NotificationPreferencesJSON;
    if (typeof preferences === 'string') {
      preferences = JSON.parse(preferences);
    }

    res.status(200).json({ preferences: preferences || DEFAULT_PREFERENCES });
  } catch (error) {
    console.error("GET PREFERENCES ERROR:", error);
    res.status(500).json({ message: "Database error" });
  }
};

// PUT /api/supplier/settings
exports.updateNotificationPreferences = async (req, res) => {
  try {
    const { preferences } = req.body;

    if (!Array.isArray(preferences)) {
      return res.status(400).json({ message: "Invalid preferences format" });
    }

    await db.query(
      'UPDATE supplier SET NotificationPreferencesJSON = ? WHERE SupplierID = ?',
      [JSON.stringify(preferences), req.user.id]
    );

    res.status(200).json({ message: "Preferences saved successfully" });
  } catch (error) {
    console.error("UPDATE PREFERENCES ERROR:", error);
    res.status(500).json({ message: "Database error" });
  }
};