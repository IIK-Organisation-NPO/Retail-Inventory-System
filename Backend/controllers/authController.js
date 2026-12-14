const sendOTPEmail = require('../config/email');
const sendSMS = require('../config/sms'); 
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { recordLogin } = require('../services/sessionService');

const generateOTP = () => Math.floor(100000 + Math.random() * 900000).toString();

// Helper to format South African mobile numbers
const getAlternateNumber = (number) => {
  let cleanNum = number.trim().replace(/\s/g, '');
  if (cleanNum.startsWith('0')) return '+27' + cleanNum.substring(1);
  if (cleanNum.startsWith('+27')) return '0' + cleanNum.substring(3);
  return cleanNum;
};

// Helper to get the correct database table based on role
const getTableForRole = (role) => {
  if (role === 'OWNER' || role === 'STORE') return 'Owner';
  if (role === 'STAFF') return 'Staff';
  if (role === 'ADMIN') return 'Admin';
  if (role === 'SUPPLIER') return 'Supplier';
  return null;
};

// A staff member is linked to their store in storeusers. When the store owner disables
// them, that link is switched off (IsActive = 0). They are blocked when they have store
// links and none of them is active. A staff member with no link rows at all (not assigned
// yet) is not blocked here.
const isStaffDisabledByStore = async (staffId) => {
  const [[row]] = await db.query(
    `SELECT COUNT(*) AS total, COALESCE(SUM(IsActive = 1), 0) AS active
       FROM storeusers
      WHERE StaffID = ?`,
    [staffId]
  );
  return Number(row.total) > 0 && Number(row.active) === 0;
};

// Password validation regex (8+ chars, upper, lower, number, special char)
const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[^A-Za-z0-9]).{8,}$/;

// --- REGISTER OWNER ---
exports.registerOwner = async (req, res) => {
  const { name, surname, email, mobileNumber, gender, disability, disabilityDescription, password } = req.body;
  
  if (!passwordRegex.test(password)) {
    return res.status(400).json({ message: "Password must be at least 8 characters, include uppercase, lowercase, a number, and a special character." });
  }

  try {
    const [existing] = await db.query('SELECT * FROM Owner WHERE Email = ?', [email]);
    if (existing.length > 0) return res.status(400).json({ message: "Email is already registered" });

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);
    const emailOtp = generateOTP();
    const otpExpiry = new Date(Date.now() + 15 * 60000); 

    await db.query(
      `INSERT INTO Owner (Name, Surname, Email, MobileNumber, Gender, Disability, DisabilityDescription, PasswordHash, RoleID, EmailOTP, EmailOTPExpiry) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [name, surname, email, mobileNumber, gender, disability, disabilityDescription, hashedPassword, 2, emailOtp, otpExpiry]
    );
    
    await sendOTPEmail(email, emailOtp);
    res.status(201).json({ message: "Owner registered. Please verify your email." });
  } catch (error) {
    console.error("REGISTER OWNER ERROR:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// --- REGISTER SUPPLIER ---
exports.registerSupplier = async (req, res) => {
  const { companyName, name, surname, email, mobileNumber, gender, disability, disabilityDescription, password } = req.body;

  if (!passwordRegex.test(password)) {
    return res.status(400).json({ message: "Password must be at least 8 characters, include uppercase, lowercase, a number, and a special character." });
  }

  try {
    const [existing] = await db.query('SELECT * FROM Supplier WHERE Email = ?', [email]);
    if (existing.length > 0) return res.status(400).json({ message: "Email is already registered" });

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);
    const emailOtp = generateOTP();
    const otpExpiry = new Date(Date.now() + 15 * 60000);

    await db.query(
      `INSERT INTO Supplier (CompanyName, Name, Surname, Email, MobileNumber, Gender, Disability, DisabilityDescription, PasswordHash, RoleID, EmailOTP, EmailOTPExpiry) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [companyName, name, surname, email, mobileNumber, gender, disability, disabilityDescription, hashedPassword, 4, emailOtp, otpExpiry]
    );
    
    await sendOTPEmail(email, emailOtp);
    res.status(201).json({ message: "Supplier registered. Please verify your email." });
  } catch (error) {
    console.error("REGISTER SUPPLIER ERROR:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// --- VERIFY EMAIL OTP ---
exports.verifyEmail = async (req, res) => {
  const { email, otp, role } = req.body;
  const tableName = getTableForRole(role);

  if (!tableName) return res.status(400).json({ message: "Invalid role" });

  try {
    const [results] = await db.query(
      `SELECT * FROM ${tableName} WHERE Email = ? AND EmailOTP = ? AND EmailOTPExpiry > NOW()`, 
      [email, otp]
    );
    
    if (results.length === 0) return res.status(400).json({ message: "Invalid or expired OTP" });

    await db.query(
      `UPDATE ${tableName} SET IsEmailVerified = 1, EmailOTP = NULL, EmailOTPExpiry = NULL WHERE Email = ?`, 
      [email]
    );
    res.status(200).json({ message: "Email verified successfully! You can now log in." });
  } catch (error) {
    res.status(500).json({ message: "Database error" });
  }
};

// --- HELPER: Process Login ---
const processLogin = async (user, actualRole, providedPassword, res) => {
  try {
    if (!user.IsActive) {
      return res.status(403).json({
        message: actualRole === 'STAFF'
          ? "Your account has been disabled. Contact your store owner."
          : "Account disabled. Contact Administrator.",
      });
    }
    if (!user.PasswordHash) return res.status(500).json({ message: "Database error: Missing password hash" });

    const isMatch = await bcrypt.compare(providedPassword, user.PasswordHash);
    
    if (!isMatch) {
      console.log(`❌ [LOGIN FAILED] Password mismatch for ${user.Email}`);
      return res.status(401).json({ message: "Invalid email or password" });
    }

    // A staff member the store owner has disabled cannot sign in
    if (actualRole === 'STAFF' && await isStaffDisabledByStore(user.StaffID)) {
      return res.status(403).json({
        message: "Your account has been disabled. Contact your store owner.",
      });
    }

    console.log(`✅ [LOGIN SUCCESS] Password matched for ${user.Email}`);

    const userId = user.OwnerID || user.StaffID || user.AdminID || user.SupplierID;
    const token = jwt.sign(
      { id: userId, role: actualRole },
      process.env.JWT_SECRET || 'super_secret_mvp_key', 
      { expiresIn: '1d' }
    );

    // Record the sign-in (feeds "Last sign-in" on the admin Users page).
    // recordLogin never throws, so a problem here cannot block the login.
    await recordLogin(actualRole, userId);

    res.status(200).json({
      message: "Login successful",
      token,
      role: actualRole,
      user: {
        id: userId,
        name: user.Name,
        surname: user.Surname,
        email: user.Email,
        companyName: user.CompanyName || null, // ← new
      },
    });
  } catch (error) {
    console.error("PROCESS LOGIN ERROR:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};

// --- LOGIN ---
exports.login = async (req, res) => {
  const { email: identifier, password, role } = req.body;
  
  try {
    const tableName = getTableForRole(role);
    if (!tableName) return res.status(400).json({ message: "Invalid role" });

    const altNumber = getAlternateNumber(identifier);

    const [results] = await db.query(
      `SELECT * FROM ${tableName} WHERE Email = ? OR MobileNumber = ? OR MobileNumber = ?`, 
      [identifier, identifier, altNumber]
    );
    
    if (results.length === 0 && role === 'STORE') {
      const [staffResults] = await db.query(
        'SELECT * FROM Staff WHERE Email = ? OR MobileNumber = ? OR MobileNumber = ?', 
        [identifier, identifier, altNumber]
      );
      
      if (staffResults.length === 0) {
        return res.status(401).json({ message: "Invalid email, mobile number, or password" });
      }
      
      return await processLogin(staffResults[0], 'STAFF', password, res);
    }

    if (results.length === 0) {
      return res.status(401).json({ message: "Invalid email, mobile number, or password" });
    }

    return await processLogin(results[0], role === 'STORE' ? 'OWNER' : role, password, res);
  } catch (error) {
    console.error("LOGIN ERROR:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// --- REQUEST OTP (FORGOT PASSWORD) ---
exports.requestOTP = async (req, res) => {
  const { identifier, role } = req.body;
  const tableName = getTableForRole(role);
  
  if (!tableName) return res.status(400).json({ message: "Invalid role" });
  if (!identifier) return res.status(400).json({ message: "Email or mobile number is required" });

  // Determine if the identifier is an email or phone number
  const isEmail = identifier.includes('@');
  const altNumber = isEmail ? null : getAlternateNumber(identifier);

  try {
    // 1. Find user by Email OR MobileNumber
    let query = isEmail 
      ? `SELECT * FROM ${tableName} WHERE Email = ?`
      : `SELECT * FROM ${tableName} WHERE MobileNumber = ? OR MobileNumber = ?`;
      
    let params = isEmail ? [identifier] : [identifier, altNumber];

    const [results] = await db.query(query, params);
    
    // For security, don't reveal if user exists or not
    if (results.length === 0) {
      return res.status(200).json({ message: "If this account exists, an OTP has been sent." });
    }

    const user = results[0];
    const userId = user.OwnerID || user.AdminID || user.StaffID || user.SupplierID;
    const destination = isEmail ? user.Email : user.MobileNumber;

    const roleIdColumn = role === 'STORE' ? 'OwnerID' : `${role}ID`;

    // 2. Generate OTP and hash it
    const otp = generateOTP();
    const salt = await bcrypt.genSalt(10);
    const hashedOtp = await bcrypt.hash(otp, salt);
    const expiryTime = new Date(Date.now() + 15 * 60000); 

    // 3. Save to PasswordReset table
    await db.query(
      `INSERT INTO PasswordReset (UserType, ${roleIdColumn}, ResetMethod, Destination, OTPHash, ExpiresAt) 
       VALUES (?, ?, ?, ?, ?, ?)`,
      [role, userId, isEmail ? 'Email' : 'SMS', destination, hashedOtp, expiryTime]
    );

    // 4. Send the OTP
    if (isEmail) {
      await sendOTPEmail(destination, otp);
      console.log(`📧 Email OTP sent to ${destination}`);
    } else {
      await sendSMS(destination, otp);
    }
    
    res.status(200).json({ message: "OTP sent successfully" });
  } catch (error) {
    console.error("REQUEST OTP ERROR:", error);
    res.status(500).json({ message: "Database error" });
  }
};

// --- RESET PASSWORD ---
exports.resetPassword = async (req, res) => {
  const { identifier, otp, newPassword, role } = req.body;
  const tableName = getTableForRole(role);

  if (!tableName) return res.status(400).json({ message: "Invalid role" });
  if (!passwordRegex.test(newPassword)) {
    return res.status(400).json({ message: "Password must be at least 8 characters, include uppercase, lowercase, a number, and a special character." });
  }

  const isEmail = identifier.includes('@');
  const altNumber = isEmail ? null : getAlternateNumber(identifier);

  try {
    // 1. Find the latest valid reset request
    let query = isEmail
      ? `SELECT * FROM PasswordReset WHERE UserType = ? AND Destination = ? AND ExpiresAt > NOW() AND IsUsed = FALSE ORDER BY CreatedAt DESC LIMIT 1`
      : `SELECT * FROM PasswordReset WHERE UserType = ? AND (Destination = ? OR Destination = ?) AND ExpiresAt > NOW() AND IsUsed = FALSE ORDER BY CreatedAt DESC LIMIT 1`;
      
    let params = isEmail ? [role, identifier] : [role, identifier, altNumber];

    const [resetResults] = await db.query(query, params);
    
    if (resetResults.length === 0) {
      return res.status(400).json({ message: "Invalid or expired OTP" });
    }

    const resetRequest = resetResults[0];

    // 2. Compare OTP
    const isValidOTP = await bcrypt.compare(otp, resetRequest.OTPHash);
    if (!isValidOTP) {
      return res.status(400).json({ message: "Invalid or expired OTP" });
    }

    // 3. Hash new password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(newPassword, salt);
    
    const userIdColumn = role === 'STORE' ? 'OwnerID' : `${role}ID`; 
    const userId = resetRequest[userIdColumn]; 

    // 4. Update Password & Mark OTP as used
    await db.query(`UPDATE ${tableName} SET PasswordHash = ? WHERE ${userIdColumn} = ?`, [hashedPassword, userId]);
    await db.query(`UPDATE PasswordReset SET IsUsed = TRUE WHERE ResetID = ?`, [resetRequest.ResetID]);
    
    res.status(200).json({ message: "Password reset successfully" });
  } catch (error) {
    console.error("RESET PASSWORD ERROR:", error);
    res.status(500).json({ message: "Server error" });
  }
};