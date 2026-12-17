const jwt = require('jsonwebtoken');
const db = require('../config/db');

// Works whether config/db exports a callback pool or a promise pool
const pool = typeof db.promise === 'function' ? db.promise() : db;

// Which table and ID column hold each role's account (used to check IsActive).
const ACCOUNT_TABLES = {
  ADMIN:    { table: 'admin',    idColumn: 'AdminID' },
  OWNER:    { table: 'owner',    idColumn: 'OwnerID' },
  STAFF:    { table: 'staff',    idColumn: 'StaffID' },
  SUPPLIER: { table: 'supplier', idColumn: 'SupplierID' },
};

// --- VERIFY TOKEN ---
// Checks the token AND that the account is still active, so disabling a user
// stops them straight away instead of when their token expires.
// Staff are also stopped when their store owner disables them (storeusers.IsActive).
const verifyToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ message: "Access Denied. No token provided." });
  }

  jwt.verify(token, process.env.JWT_SECRET || 'super_secret_mvp_key', async (err, decoded) => {
    if (err) {
      return res.status(403).json({ message: "Invalid or expired token." });
    }

    const account = ACCOUNT_TABLES[String(decoded.role || '').toUpperCase()];
    if (!account) {
      return res.status(403).json({ message: "Access Denied. User role not found in token." });
    }

    try {
      const [rows] = await pool.query(
        `SELECT IsActive FROM ${account.table} WHERE ${account.idColumn} = ? LIMIT 1`,
        [decoded.id]
      );

      if (rows.length === 0) {
        return res.status(401).json({ message: "Account not found.", code: "ACCOUNT_NOT_FOUND" });
      }

      if (Number(rows[0].IsActive) !== 1) {
        return res.status(403).json({
          message: "Account disabled. Contact Administrator.",
          code: "ACCOUNT_DISABLED",
        });
      }

      // A staff member is blocked when they have store links and none of them is active.
      // A staff member with no link rows at all (not assigned yet) is not blocked here.
      if (account.table === 'staff') {
        const [links] = await pool.query(
          `SELECT COUNT(*) AS total, COALESCE(SUM(IsActive = 1), 0) AS active
             FROM storeusers
            WHERE StaffID = ?`,
          [decoded.id]
        );

        if (Number(links[0].total) > 0 && Number(links[0].active) === 0) {
          return res.status(403).json({
            message: "Your account has been disabled. Contact your store owner.",
            code: "ACCOUNT_DISABLED",
          });
        }
      }
    } catch (dbErr) {
      console.error('verifyToken account check error:', dbErr.message);
      return res.status(500).json({ message: "Could not verify your account." });
    }

    req.user = decoded;
    next();
  });
};

// --- AUTHORIZE ROLES ---
// FIXED: Accepts multiple roles (e.g., authorizeRole('OWNER', 'STAFF'))
const authorizeRole = (...allowedRoles) => {
  return (req, res, next) => {
    // Safety check: make sure the token actually contained a user role
    if (!req.user || !req.user.role) {
      return res.status(403).json({ message: "Access Denied. User role not found in token." });
    }

    // Check if the logged-in user's role is in the list of allowed roles
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ 
        message: `Access Denied. Requires one of these roles: ${allowedRoles.join(', ')}` 
      });
    }

    // If they have the right role, let them pass
    next();
  };
};

module.exports = { verifyToken, authorizeRole };