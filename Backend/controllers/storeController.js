// controllers/storeController.js
const db = require('../config/db');
const { isValidRegNumber, lookupCompany } = require('../services/cipcService');

// Reads the last 2 digits of a registration number like 2015/123456/07
//   06 -> Public, 07 -> Private, 08 -> Non-profit, 21 -> Incorporated,
//   23 -> Close corporation, anything else -> Other, nothing saved -> Not recorded
const getCompanyType = (registrationNumber) => {
  const digits = String(registrationNumber || '').replace(/\D/g, '');
  if (digits.length < 2) return 'Not recorded';

  switch (digits.slice(-2)) {
    case '06': return 'Public';
    case '07': return 'Private';
    case '08': return 'Non-profit';
    case '21': return 'Incorporated';
    case '23': return 'Close corporation';
    default:   return 'Other';
  }
};

// --- CREATE A NEW STORE ---
exports.createStore = async (req, res) => {
  const {
    storeName, registrationNumber, contactNumber, email, province, address,
    operatingHours, logoBase64, logoName, logoType,
  } = req.body;

  const municipality = req.body.municipality || req.body.storeLocation;
  const ownerId = req.user.id;

  try {
    const name = (storeName || '').trim();
    const regNumber = (registrationNumber || '').trim();
    const contact = (contactNumber || '').trim();
    const mail = (email || '').trim();
    const prov = (province || '').trim();
    const muni = (municipality || '').trim();
    const addr = (address || '').trim();
    const hours = (operatingHours || 'Not provided').trim();

    if (!name || !regNumber || !contact || !mail || !prov || !muni || !addr) {
      return res.status(400).json({ message: 'Please fill in all required fields.' });
    }
    if (name.length > 50 || mail.length > 50 || muni.length > 50 || addr.length > 50 ||
        contact.length > 20 || prov.length > 20) {
      return res.status(400).json({ message: 'One or more fields are too long. Name, email, area and address are limited to 50 characters.' });
    }
    if (!/^\S+@\S+\.\S+$/.test(mail)) {
      return res.status(400).json({ message: 'Enter a valid email address.' });
    }
    if (!isValidRegNumber(regNumber)) {
      return res.status(400).json({ message: 'Invalid registration number. Use the format YYYY/NNNNNN/NN.' });
    }

    const [sameName] = await db.query(
      'SELECT StoreID FROM STORES WHERE OwnerID = ? AND StoreName = ?',
      [ownerId, name]
    );
    if (sameName.length > 0) {
      return res.status(409).json({ message: 'You already have a store with this name.' });
    }

    const company = await lookupCompany(regNumber);
    if (!company) {
      return res.status(404).json({ message: 'No company found for this registration number.' });
    }
    if (String(company.status).toLowerCase() !== 'in business') {
      return res.status(400).json({ message: 'This company is not in business, so a store cannot be registered.' });
    }

    let logoBuffer = null;
    if (logoBase64) {
      const base64Data = logoBase64.replace(/^data:image\/\w+;base64,/, '');
      logoBuffer = Buffer.from(base64Data, 'base64');
    }

    const [result] = await db.query(
      `INSERT INTO STORES
      (OwnerID, StoreName, RegistrationNumber, ContactNumber, Email, Province, Municipality, Address, OperatingHours, StoreLogo, LogoFileName, LogoFileType)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [ownerId, name, regNumber, contact, mail, prov, muni, addr, hours, logoBuffer, logoName || null, logoType || null]
    );

    res.status(201).json({
      message: 'Store application submitted successfully!',
      storeId: result.insertId,
    });
  } catch (error) {
    console.error('CREATE STORE ERROR:', error);
    res.status(500).json({ message: 'Database error while creating store.' });
  }
};

// --- GET MY STORES ---
// Owners see all of their own stores (Pending, Approved, Rejected, Suspended)
// so they can track the status of a newly registered store.
// Staff see only the stores they are actively assigned to and that are approved.
exports.getMyStores = async (req, res) => {
  try {
    const role = String(req.user.role || '').trim().toUpperCase();

    if (role === 'OWNER') {
      const [stores] = await db.query(
        `SELECT StoreID, StoreName, LogoFileName, Status, Address, Municipality, Province, ContactNumber
         FROM Stores
         WHERE OwnerID = ?
         ORDER BY StoreID DESC`,
        [req.user.id]
      );
      return res.status(200).json(stores);
    }

    if (role === 'STAFF') {
      const [stores] = await db.query(
        `SELECT DISTINCT s.StoreID, s.StoreName, s.LogoFileName, s.Status, s.Address, s.Municipality, s.Province, s.ContactNumber
         FROM StoreUsers su
         JOIN Stores s ON s.StoreID = su.StoreID
         WHERE su.StaffID = ?
           AND su.IsActive = TRUE
           AND su.Status = 'Active'
           AND s.Status = 'Approved'`,
        [req.user.id]
      );
      return res.status(200).json(stores);
    }

    return res.status(403).json({ message: 'Access denied.' });
  } catch (error) {
    console.error('GET STORES ERROR:', error);
    res.status(500).json({ message: 'Database error' });
  }
};

// --- GET A SINGLE STORE BY ID (For Editing) ---
exports.getStoreById = async (req, res) => {
  const { storeId } = req.params;
  const ownerId = req.user.id;

  try {
    const [stores] = await db.query(
      `SELECT StoreID, OwnerID, StoreName, RegistrationNumber, ContactNumber, Email,
              Province, Municipality, Address, OperatingHours, Status, LogoFileName, LogoFileType
       FROM STORES WHERE StoreID = ? AND OwnerID = ?`,
      [storeId, ownerId]
    );

    if (stores.length === 0) {
      return res.status(404).json({ message: "Store not found or you don't have permission." });
    }

    const store = stores[0];
    res.status(200).json({
      ...store,
      companyType: getCompanyType(store.RegistrationNumber),
    });
  } catch (error) {
    console.error('GET STORE BY ID ERROR:', error);
    res.status(500).json({ message: 'Database error' });
  }
};

// --- UPDATE AN EXISTING STORE ---
// Status rules:
//   Suspended -> cannot be edited; the owner must contact support.
//   Rejected  -> goes back to Pending (this is the owner sending it again).
//   Pending / Approved -> keep their current status.
exports.updateStore = async (req, res) => {
  const { storeId } = req.params;
  const {
    storeName, contactNumber, email, province, municipality, address, operatingHours,
    logoBase64, logoName, logoType,
  } = req.body;

  const ownerId = req.user.id;

  try {
    const [existing] = await db.query(
      'SELECT * FROM STORES WHERE StoreID = ? AND OwnerID = ?',
      [storeId, ownerId]
    );

    if (existing.length === 0) {
      return res.status(403).json({ message: "Store not found or you don't have permission to edit it." });
    }

    const currentStatus = existing[0].Status;

    if (currentStatus === 'Suspended') {
      return res.status(403).json({
        message: 'This store has been suspended, so it cannot be edited. Contact support.',
        code: 'STORE_NOT_ACTIVE',
        storeStatus: 'Suspended',
      });
    }

    const nextStatus = currentStatus === 'Rejected' ? 'Pending' : currentStatus;

    let updateQuery = `
      UPDATE STORES
      SET StoreName = ?, ContactNumber = ?, Email = ?, Province = ?, Municipality = ?, Address = ?, OperatingHours = ?, Status = ?
    `;
    let queryParams = [storeName, contactNumber, email, province, municipality, address, operatingHours, nextStatus];

    if (logoBase64) {
      const base64Data = logoBase64.replace(/^data:image\/\w+;base64,/, '');
      const logoBuffer = Buffer.from(base64Data, 'base64');

      updateQuery += `, StoreLogo = ?, LogoFileName = ?, LogoFileType = ?`;
      queryParams.push(logoBuffer, logoName || null, logoType || null);
    }

    updateQuery += ` WHERE StoreID = ?`;
    queryParams.push(storeId);

    await db.query(updateQuery, queryParams);

    res.status(200).json({
      message:
        nextStatus === 'Pending'
          ? 'Store updated successfully. Awaiting Admin approval.'
          : 'Store updated successfully.',
      status: nextStatus,
    });
  } catch (error) {
    console.error('UPDATE STORE ERROR:', error);
    res.status(500).json({ message: 'Database error while updating store.' });
  }
};

// --- GET STORE LOGO IMAGE ---
// Streams the binary image directly to the browser and tells every cache
// layer (browser, service worker, proxy) to never reuse a previous copy.
exports.getStoreLogo = async (req, res) => {
  const { storeId } = req.params;
  try {
    const [rows] = await db.query(
      'SELECT StoreLogo, LogoFileType FROM STORES WHERE StoreID = ?',
      [storeId]
    );

    if (rows.length === 0 || !rows[0].StoreLogo) {
      return res.status(404).send('No logo found');
    }

    res.setHeader('Content-Type', rows[0].LogoFileType || 'image/png');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.send(rows[0].StoreLogo);
  } catch (error) {
    console.error('GET STORE LOGO ERROR:', error);
    res.status(500).send('Server error');
  }
};

// --- UPDATE / REMOVE STORE LOGO ---
// Body: { logoBase64, logoName, logoType }
// If logoBase64 is null/empty → removes the logo from the DB.
exports.updateStoreLogo = async (req, res) => {
  const { storeId } = req.params;
  const ownerId = req.user.id;
  const { logoBase64, logoName, logoType } = req.body;

  try {
    const [existing] = await db.query(
      "SELECT StoreID FROM STORES WHERE StoreID = ? AND OwnerID = ?",
      [storeId, ownerId]
    );
    if (existing.length === 0) {
      return res.status(403).json({ message: "Store not found or you don't have permission." });
    }

    let logoBuffer = null;
    if (logoBase64) {
      const base64Data = logoBase64.replace(/^data:image\/\w+;base64,/, "");
      logoBuffer = Buffer.from(base64Data, "base64");
    }

    await db.query(
      "UPDATE STORES SET StoreLogo = ?, LogoFileName = ?, LogoFileType = ? WHERE StoreID = ?",
      [logoBuffer, logoBuffer ? logoName || null : null, logoBuffer ? logoType || null : null, storeId]
    );

    res.status(200).json({
      message: logoBuffer ? "Logo updated successfully." : "Logo removed successfully.",
      hasLogo: Boolean(logoBuffer),
    });
  } catch (error) {
    console.error("UPDATE STORE LOGO ERROR:", error);
    res.status(500).json({ message: "Database error while updating the logo." });
  }
};