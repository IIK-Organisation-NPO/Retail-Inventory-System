const fs = require('fs');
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

// aggregateddemand.Status values that suppliers may quote on.
// Must match OPEN_STATUSES in demandController.js.
const OPEN_DEMAND_STATUSES = ['Open', 'Pending'];

// The supplier table's Status column defaults to 'Pending' for every new
// account, so "never registered" is detected by RegistrationNumber being NULL.
const deriveApprovalStatus = (row) => {
  if (row.Status === 'Approved') return 'APPROVED';
  if (row.Status === 'Suspended') return 'SUSPENDED';
  if (row.Status === 'Rejected') return 'REJECTED';
  return row.RegistrationNumber ? 'PENDING' : 'NOT_REGISTERED';
};

const parseJsonColumn = (val, fallback) => {
  if (val == null) return fallback;
  if (Array.isArray(val)) return val;
  if (typeof val === 'object') return fallback;
  try {
    const parsed = JSON.parse(val);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
};

// GET /api/supplier/dashboard
// Returns only what the dashboard prototype shows:
//   - 4 stat cards, the "new requests match your categories" banner
//   - Open demand requests (Product, Combined demand, Stores, Closes, Status)
//   - Orders waiting for you (Order, Product, Quantity, Total, Deliver by)
//   - Recent quotations (Product, Unit price, Status)
exports.getDashboard = async (req, res) => {
  try {
    const supplierId = req.user && req.user.id;
    const role = req.user && req.user.role;

    if (role !== 'SUPPLIER') {
      return res.status(403).json({ message: 'Access denied. Supplier role required.' });
    }

    if (supplierId === undefined || supplierId === null) {
      console.error('SUPPLIER DASHBOARD: req.user has no id. req.user =', req.user);
      return res.status(401).json({ message: 'Invalid token. Please log in again.' });
    }

    const [[profile]] = await db.query(
      `SELECT SupplierID, CompanyName, Name, Surname, Email, MobileNumber,
              IsActive, IsEmailVerified, CreatedAt,
              Status, RegistrationNumber, CategoriesJSON
         FROM supplier
        WHERE SupplierID = ?`,
      [supplierId]
    );

    if (!profile) {
      return res.status(404).json({ message: 'Supplier profile not found.' });
    }

    const approvalStatus = deriveApprovalStatus(profile);

    let stats = {
      openDemandRequests: 0,
      notQuotedYet: 0,
      quotesAccepted: 0,
      ordersToConfirm: 0,
    };
    let newMatchingRequests = 0;
    let demandRequests = [];
    let ordersWaiting = [];
    let recentQuotes = [];
    let sectionsError = null;

    // Demand requests, orders and quotations are only for approved suppliers.
    if (approvalStatus === 'APPROVED') {
      try {
        // --- open demand requests (and whether this supplier already quoted) ---
        const [demandRows] = await db.query(
          `SELECT d.Demand_id, d.TotalQuantity, d.UnitOfMeasure,
                  DATE_FORMAT(d.ClosesAt, '%Y-%m-%d') AS ClosesAt,
                  p.ProductName, c.CategoryName, q.QuoteID,
                  (SELECT COUNT(DISTINCT pr.StoreID)
                     FROM purchaserequestitem pri
                     JOIN purchaserequest pr ON pr.RequestID = pri.Request_id
                    WHERE pri.Demand_id = d.Demand_id) AS Stores
             FROM aggregateddemand d
             JOIN products p ON p.ProductID = d.ProductID
             JOIN category c ON c.CategoryID = p.CategoryID
             LEFT JOIN supplierquotes q
                    ON q.Demand_id = d.Demand_id AND q.SupplierID = ?
            WHERE d.Status IN (?) AND d.TotalQuantity > 0
            ORDER BY d.CreatedAt DESC, d.Demand_id DESC`,
          [supplierId, OPEN_DEMAND_STATUSES]
        );

        const myCategories = parseJsonColumn(profile.CategoriesJSON, []).map((c) =>
          String(c).trim().toLowerCase()
        );

        stats.openDemandRequests = demandRows.length;
        stats.notQuotedYet = demandRows.filter((r) => !r.QuoteID).length;
        newMatchingRequests = demandRows.filter(
          (r) =>
            !r.QuoteID &&
            myCategories.includes(String(r.CategoryName).trim().toLowerCase())
        ).length;

        demandRequests = demandRows.slice(0, 5).map((r) => ({
          id: r.Demand_id,
          product: r.ProductName,
          combinedDemand: `${r.TotalQuantity} ${r.UnitOfMeasure || ''}`.trim(),
          stores: Number(r.Stores) || 0,
          closes: r.ClosesAt || null,
          status: r.QuoteID ? 'Quote submitted' : 'New',
        }));

        // --- quotes accepted ---
        const [[accepted]] = await db.query(
          `SELECT COUNT(*) AS total
             FROM supplierquotes
            WHERE SupplierID = ? AND Status = 'Accepted'`,
          [supplierId]
        );
        stats.quotesAccepted = Number(accepted.total) || 0;

        // --- orders to confirm ---
        const [[toConfirm]] = await db.query(
          `SELECT COUNT(*) AS total
             FROM purchaseorders
            WHERE SupplierID = ? AND Status = 'Pending'`,
          [supplierId]
        );
        stats.ordersToConfirm = Number(toConfirm.total) || 0;

        // --- orders waiting for you ---
        const [orderRows] = await db.query(
          `SELECT po.PurchaseOrderID,
                  DATE_FORMAT(po.DueDate, '%Y-%m-%d') AS DueDate,
                  p.ProductName, q.Quantity, q.TotalAmount
             FROM purchaseorders po
             LEFT JOIN aggregateddemand d ON d.Demand_id = po.Demand_id
             LEFT JOIN products p ON p.ProductID = d.ProductID
             LEFT JOIN supplierquotes q
                    ON q.Demand_id = po.Demand_id AND q.SupplierID = po.SupplierID
            WHERE po.SupplierID = ? AND po.Status = 'Pending'
            ORDER BY po.CreatedAt DESC, po.PurchaseOrderID DESC
            LIMIT 5`,
          [supplierId]
        );
        ordersWaiting = orderRows.map((r) => ({
          id: r.PurchaseOrderID,
          order: `ORD-${String(r.PurchaseOrderID).padStart(3, '0')}`,
          product: r.ProductName || null,
          quantity: r.Quantity === null ? null : Number(r.Quantity),
          total: r.TotalAmount === null ? null : Number(r.TotalAmount),
          deliverBy: r.DueDate || null,
        }));

        // --- recent quotations: Product, Unit price, Status ---
        const [quoteRows] = await db.query(
          `SELECT q.QuoteID, p.ProductName, q.UnitPrice, q.Status
             FROM supplierquotes q
             LEFT JOIN aggregateddemand d ON d.Demand_id = q.Demand_id
             LEFT JOIN products p ON p.ProductID = d.ProductID
            WHERE q.SupplierID = ?
            ORDER BY q.QuoteDate DESC, q.QuoteID DESC
            LIMIT 5`,
          [supplierId]
        );
        recentQuotes = quoteRows.map((r) => ({
          id: r.QuoteID,
          product: r.ProductName || null,
          unitPrice: r.UnitPrice === null ? null : Number(r.UnitPrice),
          status: r.Status,
        }));
      } catch (sectionErr) {
        sectionsError = sectionErr;
        console.error('SUPPLIER DASHBOARD SECTIONS ERROR:', sectionErr);
      }
    }

    const response = {
      supplier: {
        id:              profile.SupplierID,
        companyName:     profile.CompanyName,
        contactName:     `${profile.Name} ${profile.Surname}`.trim(),
        email:           profile.Email,
        mobileNumber:    profile.MobileNumber,
        isActive:        !!profile.IsActive,
        isEmailVerified: !!profile.IsEmailVerified,
        memberSince:     profile.CreatedAt,
        approvalStatus,
        cipcNumber:      profile.RegistrationNumber,
      },
      newMatchingRequests,
      stats,
      demandRequests,
      ordersWaiting,
      recentQuotes,
    };

    if (sectionsError) {
      response.sectionsDebug = sectionsError.message;
    }

    return res.status(200).json(response);
  } catch (err) {
    console.error('SUPPLIER DASHBOARD ERROR:', err);
    return res.status(500).json({
      message: 'Server error.',
      debug: err && err.message,
      debugCode: err && err.code,
      debugSql: err && err.sql,
    });
  }
};

// GET /api/supplier/profile
exports.getProfile = async (req, res) => {
  try {
    const supplierId = req.user.id;
    const { role } = req.user;

    if (role !== 'SUPPLIER') {
      return res.status(403).json({ message: 'Access denied. Supplier role required.' });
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

    return res.status(200).json({
      SupplierID:      profile.SupplierID,
      CompanyName:     profile.CompanyName,
      Name:            profile.Name,
      Surname:         profile.Surname,
      Email:           profile.Email,
      MobileNumber:    profile.MobileNumber,
      IsActive:        !!profile.IsActive,
      IsEmailVerified: !!profile.IsEmailVerified,
      CreatedAt:       profile.CreatedAt,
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
    const { role } = req.user;

    if (role !== 'SUPPLIER') {
      return res.status(403).json({ message: 'Access denied. Supplier role required.' });
    }

    const { errors, cleaned } = validateSupplierProfileUpdate(req.body);
    if (Object.keys(errors).length > 0) {
      return res.status(400).json({ message: 'Validation failed.', errors });
    }

    const [[current]] = await db.query(
      'SELECT CompanyName, Email, MobileNumber FROM supplier WHERE SupplierID = ?',
      [supplierId]
    );
    if (!current) {
      return res.status(404).json({ message: 'Supplier profile not found.' });
    }

    const emailChanged = String(current.Email).toLowerCase() !== cleaned.email;
    const mobileChanged = String(current.MobileNumber) !== cleaned.mobile;

    const uniquenessErrors = {};

    if (emailChanged) {
      const [taken] = await db.query(
        'SELECT SupplierID FROM supplier WHERE Email = ? AND SupplierID <> ?',
        [cleaned.email, supplierId]
      );
      if (taken.length > 0) {
        uniquenessErrors.email =
          'This email is already used by another supplier.';
      }
    }

    if (mobileChanged) {
      const [taken] = await db.query(
        'SELECT SupplierID FROM supplier WHERE MobileNumber = ? AND SupplierID <> ?',
        [cleaned.mobile, supplierId]
      );
      if (taken.length > 0) {
        uniquenessErrors.mobile =
          'This mobile number is already used by another supplier.';
      }
    }

    if (Object.keys(uniquenessErrors).length > 0) {
      return res
        .status(409)
        .json({ message: 'Validation failed.', errors: uniquenessErrors });
    }

    if (!emailChanged) {
      await db.query(
        `UPDATE supplier
            SET CompanyName = ?, MobileNumber = ?
          WHERE SupplierID = ?`,
        [cleaned.companyName, cleaned.mobile, supplierId]
      );

      const [[updated]] = await db.query(
        `SELECT SupplierID, CompanyName, Name, Surname, Email, MobileNumber,
                IsActive, IsEmailVerified, CreatedAt
           FROM supplier WHERE SupplierID = ?`,
        [supplierId]
      );

      return res.status(200).json({
        updated: true,
        requiresVerification: false,
        message: 'Profile updated successfully.',
        supplier: {
          id:              updated.SupplierID,
          companyName:     updated.CompanyName,
          contactName:     `${updated.Name} ${updated.Surname}`.trim(),
          email:           updated.Email,
          mobileNumber:    updated.MobileNumber,
          isActive:        !!updated.IsActive,
          isEmailVerified: !!updated.IsEmailVerified,
          memberSince:     updated.CreatedAt,
        },
      });
    }

    const otp = generateOTP();
    const expiry = new Date(Date.now() + 15 * 60000);

    await db.query(
      `UPDATE supplier
          SET CompanyName = ?, Email = ?, MobileNumber = ?,
              IsEmailVerified = 0, EmailOTP = ?, EmailOTPExpiry = ?
        WHERE SupplierID = ?`,
      [cleaned.companyName, cleaned.email, cleaned.mobile, otp, expiry, supplierId]
    );

    sendOTPEmail(cleaned.email, otp).catch((e) =>
      console.error('SEND NEW EMAIL OTP ERROR:', e)
    );

    return res.status(200).json({
      updated: true,
      requiresVerification: true,
      emailChanged: true,
      emailSent: true,
      email: cleaned.email,
      message:
        'Email updated. We sent a 6-digit code to your new email. Please verify it to continue.',
    });
  } catch (err) {
    console.error('SUPPLIER UPDATE PROFILE ERROR:', err);
    return res.status(500).json({
      message: 'Server error.',
      debug: err && err.message,
      debugCode: err && err.code,
      debugSql: err && err.sql,
    });
  }
};

// POST /api/supplier/resend-email-otp
exports.resendEmailOTP = async (req, res) => {
  try {
    const supplierId = req.user.id;
    const { role } = req.user;

    if (role !== 'SUPPLIER') {
      return res.status(403).json({ message: 'Access denied. Supplier role required.' });
    }

    const [[row]] = await db.query(
      'SELECT Email FROM supplier WHERE SupplierID = ?',
      [supplierId]
    );

    if (!row || !row.Email) {
      return res.status(404).json({ message: 'Supplier profile not found.' });
    }

    const otp = generateOTP();
    const expiry = new Date(Date.now() + 15 * 60000);

    await db.query(
      'UPDATE supplier SET EmailOTP = ?, EmailOTPExpiry = ? WHERE SupplierID = ?',
      [otp, expiry, supplierId]
    );

    await sendOTPEmail(row.Email, otp);

    return res.status(200).json({
      success: true,
      message: 'A new verification code has been sent to your email.',
    });
  } catch (err) {
    console.error('SUPPLIER RESEND OTP ERROR:', err);
    return res.status(500).json({ message: 'Server error.' });
  }
};

// PUT /api/supplier/change-password  (Step 4B)
exports.changePassword = async (req, res) => {
  try {
    const supplierId = req.user.id;
    const { role } = req.user;

    if (role !== 'SUPPLIER') {
      return res.status(403).json({ message: 'Access denied. Supplier role required.' });
    }

    const { currentPassword, newPassword } = req.body;

    const [[row]] = await db.query(
      'SELECT PasswordHash, IsActive FROM supplier WHERE SupplierID = ?',
      [supplierId]
    );

    if (!row) {
      return res.status(404).json({ message: 'Supplier profile not found.' });
    }

    if (!row.IsActive) {
      return res.status(403).json({
        message: 'Account is inactive. Contact support.',
      });
    }

    if (!row.PasswordHash) {
      console.error('SUPPLIER CHANGE PASSWORD: PasswordHash missing for supplier', supplierId);
      return res.status(500).json({ message: 'Server error.' });
    }

    const matches = await bcrypt.compare(currentPassword, row.PasswordHash);
    if (!matches) {
      return res.status(401).json({
        message: 'Current password is incorrect.',
        errors: { currentPassword: 'Current password is incorrect.' },
      });
    }

    const newHash = await bcrypt.hash(newPassword, 10);

    await db.query(
      'UPDATE supplier SET PasswordHash = ? WHERE SupplierID = ?',
      [newHash, supplierId]
    );

    return res.status(200).json({
      success: true,
      message: 'Password updated successfully.',
    });
  } catch (err) {
    console.error('SUPPLIER CHANGE PASSWORD ERROR:', err);
    return res.status(500).json({ message: 'Server error.' });
  }
};

// ------------------------------------------------------------------
// Step 4C — Company Profile persistence
// ------------------------------------------------------------------

// GET /api/supplier/company-profile
exports.getCompanyProfile = async (req, res) => {
  try {
    const supplierId = req.user.id;
    const { role } = req.user;

    if (role !== 'SUPPLIER') {
      return res.status(403).json({ message: 'Access denied. Supplier role required.' });
    }

    const [[row]] = await db.query(
      `SELECT CategoriesJSON, DeliveryAreasJSON, DepotsJSON
         FROM supplier
        WHERE SupplierID = ?`,
      [supplierId]
    );

    if (!row) {
      return res.status(404).json({ message: 'Supplier profile not found.' });
    }

    return res.status(200).json({
      categories:    parseJsonColumn(row.CategoriesJSON, []),
      deliveryAreas: parseJsonColumn(row.DeliveryAreasJSON, []),
      depots:        parseJsonColumn(row.DepotsJSON, []),
    });
  } catch (err) {
    console.error('SUPPLIER GET COMPANY PROFILE ERROR:', err);
    return res.status(500).json({
      message: 'Server error.',
      debug: err && err.message,
      debugCode: err && err.code,
    });
  }
};

// PUT /api/supplier/company-profile
exports.updateCompanyProfile = async (req, res) => {
  try {
    const supplierId = req.user.id;
    const { role } = req.user;

    if (role !== 'SUPPLIER') {
      return res.status(403).json({ message: 'Access denied. Supplier role required.' });
    }

    const { errors, cleaned } = validateCompanyProfileBody(req.body || {});
    if (Object.keys(errors).length > 0) {
      return res.status(400).json({ message: 'Validation failed.', errors });
    }

    const sets = [];
    const params = [];

    if (cleaned.categories !== undefined) {
      sets.push('CategoriesJSON = ?');
      params.push(JSON.stringify(cleaned.categories));
    }
    if (cleaned.deliveryAreas !== undefined) {
      sets.push('DeliveryAreasJSON = ?');
      params.push(JSON.stringify(cleaned.deliveryAreas));
    }
    if (cleaned.depots !== undefined) {
      const withIds = cleaned.depots.map((d) => ({
        id: typeof d.id === 'number' ? d.id : Date.now() + Math.floor(Math.random() * 1000),
        name: d.name,
        address: d.address,
        municipality: d.municipality,
        contact: d.contact,
      }));
      sets.push('DepotsJSON = ?');
      params.push(JSON.stringify(withIds));
    }

    if (sets.length === 0) {
      const [[row]] = await db.query(
        `SELECT CategoriesJSON, DeliveryAreasJSON, DepotsJSON
           FROM supplier WHERE SupplierID = ?`,
        [supplierId]
      );
      if (!row) {
        return res.status(404).json({ message: 'Supplier profile not found.' });
      }
      return res.status(200).json({
        message: 'Nothing to update.',
        categories:    parseJsonColumn(row.CategoriesJSON, []),
        deliveryAreas: parseJsonColumn(row.DeliveryAreasJSON, []),
        depots:        parseJsonColumn(row.DepotsJSON, []),
      });
    }

    params.push(supplierId);

    const [result] = await db.query(
      `UPDATE supplier SET ${sets.join(', ')} WHERE SupplierID = ?`,
      params
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Supplier profile not found.' });
    }

    const [[row]] = await db.query(
      `SELECT CategoriesJSON, DeliveryAreasJSON, DepotsJSON
         FROM supplier WHERE SupplierID = ?`,
      [supplierId]
    );

    return res.status(200).json({
      message: 'Company profile saved.',
      categories:    parseJsonColumn(row.CategoriesJSON, []),
      deliveryAreas: parseJsonColumn(row.DeliveryAreasJSON, []),
      depots:        parseJsonColumn(row.DepotsJSON, []),
    });
  } catch (err) {
    console.error('SUPPLIER UPDATE COMPANY PROFILE ERROR:', err);
    return res.status(500).json({
      message: 'Server error.',
      debug: err && err.message,
      debugCode: err && err.code,
      debugSql: err && err.sql,
    });
  }
};

// ------------------------------------------------------------------
// Company registration: CIPC lookup -> company details -> IIK approval
// ------------------------------------------------------------------

const PRODUCT_CATEGORIES = [
  'Groceries',
  'Drinks',
  'Snacks',
  'Household',
  'Toiletries',
  'Stationery',
  'Agriculture',
  'Hardware',
];

const PROVINCES = [
  'Eastern Cape',
  'Free State',
  'Gauteng',
  'KwaZulu-Natal',
  'Limpopo',
  'Mpumalanga',
  'Northern Cape',
  'North West',
  'Western Cape',
];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Every CIPC-number problem is returned as errors.cipcNumber so the frontend
// can show it in red under the field.
const failure = (status, message) => ({
  status,
  message,
  errors: { cipcNumber: message },
});

const sendFailure = (res, f) =>
  res.status(f.status).json({ message: f.message, errors: f.errors });

const checkCipcFormat = (cipcNumber) => {
  if (!cipcNumber) return failure(400, 'Enter your CIPC registration number.');
  if (!cipcService.isValidRegNumber(cipcNumber)) {
    return failure(400, 'Enter the CIPC number in the format YYYY/NNNNNN/NN.');
  }
  return null;
};

// Returns null when this supplier may register, otherwise a failure object.
const checkCanRegister = async (supplierId) => {
  const [[current]] = await db.query(
    'SELECT Status, RegistrationNumber FROM supplier WHERE SupplierID = ?',
    [supplierId]
  );
  if (!current) return { status: 404, message: 'Supplier profile not found.' };

  const state = deriveApprovalStatus(current);
  if (state === 'APPROVED') {
    return failure(409, 'Your company is already approved.');
  }
  if (state === 'PENDING') {
    return failure(409, 'Your application is already waiting for approval.');
  }
  if (state === 'SUSPENDED') {
    return failure(403, 'Your account is suspended. Contact IIK.');
  }
  return null; // NOT_REGISTERED and REJECTED may (re)submit
};

// Looks the number up and applies the registration rules.
// Returns { company } or { failure }.
const resolveCompany = async (cipcNumber, supplierId) => {
  let company;
  try {
    company = await cipcService.lookupCompany(cipcNumber);
  } catch (err) {
    console.error('SUPPLIER CIPC LOOKUP ERROR:', err);
    return {
      failure: failure(
        502,
        'We could not check CIPC right now. Please try again shortly.'
      ),
    };
  }

  if (!company) {
    return {
      failure: failure(404, 'No company found with that registration number.'),
    };
  }

  if (String(company.status).trim().toLowerCase() !== 'in business') {
    return {
      failure: failure(
        400,
        `CIPC lists this company as "${company.status}". Only companies that are in business can register.`
      ),
    };
  }

  const [taken] = await db.query(
    'SELECT SupplierID FROM supplier WHERE RegistrationNumber = ? AND SupplierID <> ?',
    [cipcNumber, supplierId]
  );
  if (taken.length > 0) {
    return {
      failure: failure(
        409,
        'This CIPC number is already registered by another supplier.'
      ),
    };
  }

  return { company };
};

// POST /api/supplier/verify-cipc   body: { cipcNumber }
exports.verifyCipc = async (req, res) => {
  try {
    const supplierId = req.user.id;
    const cipcNumber = String((req.body && req.body.cipcNumber) || '').trim();

    const blocked =
      checkCipcFormat(cipcNumber) || (await checkCanRegister(supplierId));
    if (blocked) return sendFailure(res, blocked);

    const result = await resolveCompany(cipcNumber, supplierId);
    if (result.failure) return sendFailure(res, result.failure);

    const { company } = result;
    return res.status(200).json({
      registrationNumber: cipcNumber,
      companyName: company.companyName,
      companyType: company.companyType || null,
      registrationDate: company.registrationDate || null,
      status: company.status,
      address: company.address || null,
      source: company.source, // 'mock' or 'live'
    });
  } catch (err) {
    console.error('SUPPLIER VERIFY CIPC ERROR:', err);
    return res.status(500).json({ message: 'Failed to verify CIPC number.' });
  }
};

const parseStringArray = (raw) => {
  if (Array.isArray(raw)) return raw.map((v) => String(v));
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((v) => String(v)) : null;
  } catch {
    return null;
  }
};

const validateRegistrationDetails = (body, company) => {
  const errors = {};

  const contactPerson = String(body.contactPerson || '').trim();
  if (!contactPerson) errors.contactPerson = 'Enter the contact person’s name.';
  else if (contactPerson.length > 100) {
    errors.contactPerson = 'Contact person must be 100 characters or fewer.';
  }

  const contactMobile = String(body.contactMobile || '').replace(/[\s-]/g, '');
  if (!contactMobile) errors.contactMobile = 'Enter a contact mobile number.';
  else if (!/^\+?\d{9,15}$/.test(contactMobile)) {
    errors.contactMobile = 'Enter a valid mobile number.';
  }

  const contactEmail = String(body.contactEmail || '').trim();
  if (!contactEmail) errors.contactEmail = 'Enter a contact email address.';
  else if (!EMAIL_PATTERN.test(contactEmail) || contactEmail.length > 100) {
    errors.contactEmail = 'Enter a valid email address.';
  }

  const website = String(body.website || '').trim();
  if (website) {
    let validUrl = false;
    try {
      const url = new URL(website);
      validUrl = url.protocol === 'http:' || url.protocol === 'https:';
    } catch {
      validUrl = false;
    }
    if (!validUrl || website.length > 100) {
      errors.website =
        'Enter a full web address starting with http:// or https://';
    }
  }

  const categories = parseStringArray(body.categories);
  if (!categories || categories.length === 0) {
    errors.categories = 'Choose at least one product category.';
  } else if (categories.some((c) => !PRODUCT_CATEGORIES.includes(c))) {
    errors.categories = 'One of the product categories is not valid.';
  }

  let deliveryAreas = parseStringArray(body.deliveryAreas);
  if (!deliveryAreas || deliveryAreas.length === 0) {
    errors.deliveryAreas = 'Add at least one delivery area.';
  } else {
    deliveryAreas = [...new Set(deliveryAreas.map((a) => a.trim()).filter(Boolean))];
    if (deliveryAreas.length === 0) {
      errors.deliveryAreas = 'Add at least one delivery area.';
    } else if (deliveryAreas.length > 30 || deliveryAreas.some((a) => a.length > 50)) {
      errors.deliveryAreas =
        'Use up to 30 delivery areas of 50 characters or fewer.';
    }
  }

  const sameAsRegistered =
    body.sameRegisteredAddress === true || body.sameRegisteredAddress === 'true';
  const businessAddress = sameAsRegistered
    ? String(company.address || '').trim()
    : String(body.businessAddress || '').trim();
  if (!businessAddress) {
    errors.businessAddress = sameAsRegistered
      ? 'CIPC did not return a registered address. Enter the business address.'
      : 'Enter the business address.';
  } else if (businessAddress.length > 255) {
    errors.businessAddress = 'Business address must be 255 characters or fewer.';
  }

  const postalAddress = String(body.postalAddress || '').trim();
  if (postalAddress.length > 255) {
    errors.postalAddress = 'Postal address must be 255 characters or fewer.';
  }

  const province = String(body.province || '').trim();
  if (!PROVINCES.includes(province)) errors.province = 'Select a province.';

  return {
    errors,
    cleaned: {
      contactPerson,
      contactMobile,
      contactEmail,
      website: website || null,
      categories,
      deliveryAreas,
      businessAddress,
      postalAddress: postalAddress || null,
      province,
    },
  };
};

const removeUpload = (file) => {
  if (file && file.path) fs.unlink(file.path, () => {});
};

// POST /api/supplier/register   (multipart/form-data)
exports.registerSupplier = async (req, res) => {
  try {
    const supplierId = req.user.id;
    const body = req.body || {};
    const cipcNumber = String(body.cipcNumber || '').trim();

    const blocked =
      checkCipcFormat(cipcNumber) || (await checkCanRegister(supplierId));
    if (blocked) {
      removeUpload(req.file);
      return sendFailure(res, blocked);
    }

    // The company data is fetched again here: the server never trusts
    // company details sent by the browser.
    const result = await resolveCompany(cipcNumber, supplierId);
    if (result.failure) {
      removeUpload(req.file);
      return sendFailure(res, result.failure);
    }
    const { company } = result;

    const { errors, cleaned } = validateRegistrationDetails(body, company);
    if (Object.keys(errors).length > 0) {
      removeUpload(req.file);
      return res.status(400).json({ message: 'Validation failed.', errors });
    }

    const logoUrl = req.file
      ? `/uploads/supplier-logos/${req.file.filename}`
      : null;

    await db.query(
      `UPDATE supplier
          SET RegistrationNumber = ?,
              CompanyType        = ?,
              RegistrationDate   = ?,
              CipcStatus         = ?,
              RegisteredAddress  = ?,
              ContactPerson      = ?,
              ContactMobile      = ?,
              ContactEmail       = ?,
              Website            = ?,
              BusinessAddress    = ?,
              PostalAddress      = ?,
              Province           = ?,
              CategoriesJSON     = ?,
              DeliveryAreasJSON  = ?,
              LogoUrl            = COALESCE(?, LogoUrl),
              Status             = 'Pending'
        WHERE SupplierID = ?`,
      [
        cipcNumber,
        company.companyType || null,
        company.registrationDate || null,
        company.status,
        company.address || null,
        cleaned.contactPerson,
        cleaned.contactMobile,
        cleaned.contactEmail,
        cleaned.website,
        cleaned.businessAddress,
        cleaned.postalAddress,
        cleaned.province,
        JSON.stringify(cleaned.categories),
        JSON.stringify(cleaned.deliveryAreas),
        logoUrl,
        supplierId,
      ]
    );

    return res.status(200).json({
      message: 'Application submitted. IIK will review it.',
      approvalStatus: 'PENDING',
      cipcNumber,
    });
  } catch (err) {
    removeUpload(req.file);
    console.error('SUPPLIER REGISTER ERROR:', err);
    return res.status(500).json({ message: 'Failed to submit application.' });
  }
};