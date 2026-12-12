// Backend/services/sessionService.js
//
// Records one row in the SESSIONS table every time someone signs in.
// "Last sign-in" on the admin Users page is the newest CreatedAt for that user.
//
// Usage in the login controller, right after the password (and OTP, if any) is accepted:
//   const { recordLogin } = require('../services/sessionService');
//   await recordLogin(role, user.<ID column>);   // role: 'ADMIN' | 'OWNER' | 'STAFF' | 'SUPPLIER'
const db = require('../config/db');

// Works whether config/db exports a callback pool or a promise pool
const pool = typeof db.promise === 'function' ? db.promise() : db;

// Only these columns can ever be written (the role never goes into the SQL as text).
const ROLE_COLUMNS = {
  ADMIN: 'AdminID',
  OWNER: 'OwnerID',
  STAFF: 'StaffID',
  SUPPLIER: 'SupplierID',
};

// Never throws: a problem recording the session must not stop someone signing in.
const recordLogin = async (role, userId) => {
  const column = ROLE_COLUMNS[String(role || '').toUpperCase()];
  if (!column || !userId) return null;

  try {
    const [result] = await pool.query(`INSERT INTO sessions (${column}) VALUES (?)`, [userId]);
    return result.insertId;
  } catch (err) {
    console.error('recordLogin error:', err.message);
    return null;
  }
};

module.exports = { recordLogin, ROLE_COLUMNS };