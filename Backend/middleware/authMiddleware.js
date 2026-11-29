const jwt = require('jsonwebtoken');
const db = require('../config/db'); // Import the database connection

// --- VERIFY TOKEN & CHECK SESSION ---
const verifyToken = async (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ message: "Access Denied. No token provided." });
  }

  try {
    // 1. Verify the JWT signature and expiry
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'super_secret_mvp_key');

    // 2. Check the database to ensure the session hasn't been revoked (logged out)
    if (decoded.sessionId) {
      const [sessions] = await db.query(
        'SELECT IsRevoked FROM SESSIONS WHERE SessionID = ?',
        [decoded.sessionId]
      );

      // If the session doesn't exist or has been revoked, block access
      if (sessions.length === 0 || sessions[0].IsRevoked) {
        return res.status(401).json({ 
          message: "Your session has expired or been logged out. Please log in again." 
        });
      }

      // 3. Update the LastActiveAt timestamp (Fire-and-forget, doesn't block the request)
      db.query(
        'UPDATE SESSIONS SET LastActiveAt = NOW() WHERE SessionID = ?', 
        [decoded.sessionId]
      ).catch(err => console.error("Failed to update session activity:", err));
    }

    // Attach the user data to the request object so controllers can use it
    req.user = decoded;
    next();
    
  } catch (err) {
    // This catches both invalid tokens and expired tokens
    return res.status(403).json({ message: "Invalid or expired token." });
  }
};

// --- AUTHORIZE ROLES ---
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