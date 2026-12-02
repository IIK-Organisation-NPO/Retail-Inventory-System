const sendOTPEmail = require('../config/email');
const sendSMS = require('../config/sms'); 
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');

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

const getPasswordResetUserType = (role) => ({
  STORE: 'Owner',
  OWNER: 'Owner',
  ADMIN: 'Admin',
  STAFF: 'Staff',
  SUPPLIER: 'Supplier',
})[role];

// Helper: Convert any MySQL error into a helpful, user-facing message
const getFriendlyError = (error, fallback = "An unexpected error occurred. Please try again.") => {
  if (!error) return fallback;
  
  switch (error.code) {
    case 'ER_DUP_ENTRY':
      return "This email or mobile number is already registered. Try logging in instead.";
    case 'ER_BAD_FIELD_ERROR':
      return "A required database column is missing. Please contact support.";
    case 'ER_NO_SUCH_TABLE':
      return "A required database table is missing. Please contact support.";
    case 'ER_NO_DEFAULT_FOR_FIELD':
      return "A required field is missing. Please check your form and try again.";
    case 'ER_DATA_TOO_LONG':
      return "One of the fields you entered is too long. Please shorten it and try again.";
    case 'ER_ACCESS_DENIED_ERROR':
      return "The server cannot connect to the database. Please contact support.";
    case 'ECONNREFUSED':
      return "Cannot reach the database. Please check that MySQL is running.";
    case 'ETIMEDOUT':
      return "The request timed out. Please try again.";
    default:
      return fallback;
  }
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
    if (existing.length > 0) return res.status(400).json({ message: "Email is already registered. Try logging in instead." });

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);
    const emailOtp = generateOTP();
    const otpExpiry = new Date(Date.now() + 15 * 60000); 

    await db.query(
      `INSERT INTO Owner (Name, Surname, Email, MobileNumber, Gender, Disability, DisabilityDescription, PasswordHash, RoleID, EmailOTP, EmailOTPExpiry) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [name, surname, email, mobileNumber, gender, disability, disabilityDescription, hashedPassword, 2, emailOtp, otpExpiry]
    );
    
    await sendOTPEmail(email, emailOtp);
    res.status(201).json({ message: "Owner registered. Please check your email for the verification code." });
  } catch (error) {
    console.error("REGISTER OWNER ERROR:", error);
    res.status(500).json({ 
      message: getFriendlyError(error, "Registration failed. Please try again."),
      debug: error.code 
    });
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
    if (existing.length > 0) return res.status(400).json({ message: "Email is already registered. Try logging in instead." });

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);
    const emailOtp = generateOTP();
    const otpExpiry = new Date(Date.now() + 15 * 60000);

    await db.query(
      `INSERT INTO Supplier (CompanyName, Name, Surname, Email, MobileNumber, Gender, Disability, DisabilityDescription, PasswordHash, RoleID, EmailOTP, EmailOTPExpiry) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [companyName, name, surname, email, mobileNumber, gender, disability, disabilityDescription, hashedPassword, 4, emailOtp, otpExpiry]
    );
    
    await sendOTPEmail(email, emailOtp);
    res.status(201).json({ message: "Supplier registered. Please check your email for the verification code." });
  } catch (error) {
    console.error("REGISTER SUPPLIER ERROR:", error);
    res.status(500).json({ 
      message: getFriendlyError(error, "Registration failed. Please try again."),
      debug: error.code 
    });
  }
};

// --- VERIFY EMAIL OTP ---
exports.verifyEmail = async (req, res) => {
  const { email, otp, role } = req.body;
  const tableName = getTableForRole(role);

  if (!tableName) return res.status(400).json({ message: "Invalid role. Please select a valid role." });
  if (!email || !otp) return res.status(400).json({ message: "Email and OTP code are both required." });

  try {
    const [results] = await db.query(
      `SELECT * FROM ${tableName} WHERE Email = ? AND EmailOTP = ? AND EmailOTPExpiry > NOW()`, 
      [email, otp]
    );
    
    if (results.length === 0) {
      return res.status(400).json({ message: "This verification code is invalid or has expired. Please request a new one." });
    }

    await db.query(
      `UPDATE ${tableName} SET IsEmailVerified = 1, EmailOTP = NULL, EmailOTPExpiry = NULL WHERE Email = ?`, 
      [email]
    );
    res.status(200).json({ message: "Email verified successfully! You can now log in." });
  } catch (error) {
    console.error("VERIFY EMAIL ERROR:", error);
    res.status(500).json({ 
      message: getFriendlyError(error, "Email verification failed. Please try again."),
      debug: error.code 
    });
  }
};

// --- RESEND EMAIL OTP ---
exports.resendOTP = async (req, res) => {
  const { email, role } = req.body;

  if (!email) {
    return res.status(400).json({ message: "Email address is required." });
  }

  const tableName = getTableForRole(role);
  if (!tableName) {
    return res.status(400).json({ message: "Invalid role. Please try signing up again." });
  }

  try {
    const [results] = await db.query(
      `SELECT * FROM ${tableName} WHERE Email = ?`,
      [email]
    );

    if (results.length === 0) {
      return res.status(404).json({ message: "No pending account found with this email. Please sign up again." });
    }

    const user = results[0];

    if (user.IsEmailVerified) {
      return res.status(400).json({ message: "This email is already verified. You can log in now." });
    }

    const emailOtp = generateOTP();
    const otpExpiry = new Date(Date.now() + 15 * 60000);

    await db.query(
      `UPDATE ${tableName} SET EmailOTP = ?, EmailOTPExpiry = ? WHERE Email = ?`,
      [emailOtp, otpExpiry, email]
    );

    await sendOTPEmail(email, emailOtp);

    res.status(200).json({ message: "A new verification code has been sent to your email." });

  } catch (error) {
    console.error("RESEND OTP ERROR:", error);
    res.status(500).json({ 
      message: getFriendlyError(error, "Could not resend the code. Please try again."),
      debug: error.code 
    });
  }
};

// --- HELPER: Process Login (WITH SESSION TRACKING) ---
const processLogin = async (user, actualRole, providedPassword, res) => {
  try {
    if (!user.IsActive) {
      return res.status(403).json({ message: "Your account has been disabled. Please contact the administrator." });
    }
    
    if (!user.PasswordHash) {
      return res.status(500).json({ message: "This account has no password set. Please contact support." });
    }

    const isMatch = await bcrypt.compare(providedPassword, user.PasswordHash);
    
    if (!isMatch) {
      console.log(`❌ [LOGIN FAILED] Password mismatch for ${user.Email}`);
      return res.status(401).json({ message: "Invalid email or password. Please check your details and try again." });
    }

    console.log(`✅ [LOGIN SUCCESS] Password matched for ${user.Email}`);

    // Determine the correct ID column for the database based on the role
    let idColumn = 'OwnerID';
    let auditColumn = 'Owner_id';
    if (actualRole === 'STAFF') {
      idColumn = 'StaffID';
      auditColumn = 'Staff_id';
    }
    if (actualRole === 'ADMIN') {
      idColumn = 'AdminID';
      auditColumn = 'Admin_id';
    }
    if (actualRole === 'SUPPLIER') {
      idColumn = 'SupplierID';
      auditColumn = 'Supplier_id';
    }
    if (actualRole === 'OWNER') idColumn = 'OwnerID';

    const userId = user[idColumn]; 

    await db.query(
      `INSERT INTO auditlog (${auditColumn}, Action, Description) VALUES (?, 'USER_LOGIN', ?)`,
      [userId, `Successful login for ${actualRole.toLowerCase()} account`]
    );

    // Create the Session in the Database
    const [sessionResult] = await db.query(
      `INSERT INTO SESSIONS (${idColumn}, LastActiveAt) VALUES (?, NOW())`,
      [userId]
    );
    const sessionId = sessionResult.insertId;

    // Attach SessionID to the JWT Token
    const token = jwt.sign(
      { id: userId, role: actualRole, sessionId: sessionId },
      process.env.JWT_SECRET || 'super_secret_mvp_key', 
      { expiresIn: '1d' }
    );

    res.status(200).json({
      message: "Login successful",
      token,
      role: actualRole,
      user: {
        id: userId,
        name: user.Name,
        surname: user.Surname,
        email: user.Email,
        companyName: user.CompanyName || null,
        applicationApproved:
          actualRole === 'SUPPLIER' &&
          String(user.Status || '').trim().toLowerCase() === 'approved',
      },
    });
  } catch (error) {
    console.error("PROCESS LOGIN ERROR:", error);
    res.status(500).json({ 
      message: getFriendlyError(error, "Login failed. Please try again."),
      debug: error.code 
    });
  }
};

// --- LOGIN ---
exports.login = async (req, res) => {
  const { email: rawIdentifier, password, role } = req.body || {};
  const identifier = typeof rawIdentifier === 'string' ? rawIdentifier.trim() : '';
  
  if (!identifier || !password) {
    return res.status(400).json({ message: "Please enter both your email/mobile number and password." });
  }
  
  try {
    const tableName = getTableForRole(role);
    if (!tableName) return res.status(400).json({ message: "Invalid role. Please select a valid role." });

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
        return res.status(401).json({ message: "No account found with this email or mobile number. Please check your details." });
      }
      
      return await processLogin(staffResults[0], 'STAFF', password, res);
    }

    if (results.length === 0) {
      return res.status(401).json({ message: "No account found with this email or mobile number. Please check your details." });
    }

    return await processLogin(results[0], role === 'STORE' ? 'OWNER' : role, password, res);
  } catch (error) {
    console.error("LOGIN ERROR:", error);
    res.status(500).json({ 
      message: getFriendlyError(error, "Login failed. Please try again."),
      debug: error.code 
    });
  }
};

// --- LOGOUT ---
exports.logout = async (req, res) => {
  try {
    // req.user is populated by the verifyToken middleware
    const { sessionId } = req.user; 
    
    if (sessionId) {
      await db.query('UPDATE SESSIONS SET IsRevoked = TRUE WHERE SessionID = ?', [sessionId]);
    }
    
    res.status(200).json({ message: "Logged out successfully." });
  } catch (error) {
    console.error("LOGOUT ERROR:", error);
    res.status(500).json({ message: "Failed to logout." });
  }
};

// --- REQUEST OTP (FORGOT PASSWORD) ---
exports.requestOTP = async (req, res) => {
  const { identifier, role } = req.body;
  const tableName = getTableForRole(role);
  
  if (!tableName) return res.status(400).json({ message: "Invalid role. Please select a valid role." });
  if (!identifier) return res.status(400).json({ message: "Please enter your email address or mobile number." });

  const isEmail = identifier.includes('@');
  const altNumber = isEmail ? null : getAlternateNumber(identifier);

  try {
    const findUser = (table) => db.query(
      isEmail
        ? `SELECT * FROM ${table} WHERE Email = ?`
        : `SELECT * FROM ${table} WHERE MobileNumber = ? OR MobileNumber = ?`,
      isEmail ? [identifier] : [identifier, altNumber]
    );

    let accountRole = role === 'STORE' ? 'OWNER' : role;
    const [initialResults] = await findUser(tableName);
    let results = initialResults;

    if (role === 'STORE' && results.length === 0) {
      const [staffResults] = await findUser('Staff');
      results = staffResults;
      if (results.length > 0) accountRole = 'STAFF';
    }
    
    // Security: Don't reveal if user exists or not
    if (results.length === 0) {
      return res.status(200).json({ message: "If this account exists, an OTP has been sent to your email or phone." });
    }

    const user = results[0];
    const userId = user.OwnerID || user.AdminID || user.StaffID || user.SupplierID;
    const destination = isEmail ? user.Email : user.MobileNumber;

    const roleIdColumn = accountRole === 'OWNER' ? 'OwnerID' : `${accountRole}ID`;
    const userType = getPasswordResetUserType(accountRole);

    const otp = generateOTP();
    const salt = await bcrypt.genSalt(10);
    const hashedOtp = await bcrypt.hash(otp, salt);
    const expiryTime = new Date(Date.now() + 15 * 60000); 

    await db.query(
      `INSERT INTO PasswordReset (UserType, ${roleIdColumn}, ResetMethod, Destination, OTPHash, ExpiresAt) 
       VALUES (?, ?, ?, ?, ?, ?)`,
      [userType, userId, isEmail ? 'Email' : 'SMS', destination, hashedOtp, expiryTime]
    );

    if (isEmail) {
      await sendOTPEmail(destination, otp);
      console.log(`📧 Email OTP sent to ${destination}`);
    } else {
      await sendSMS(destination, otp);
    }
    
    res.status(200).json({ message: `An OTP has been sent to your ${isEmail ? 'email' : 'phone'}. Please check and enter it below.` });
  } catch (error) {
    console.error("REQUEST OTP ERROR:", error);
    res.status(500).json({ 
      message: getFriendlyError(error, "Could not send the OTP. Please try again."),
      debug: error.code 
    });
  }
};

// --- RESET PASSWORD ---
exports.resetPassword = async (req, res) => {
  const { identifier, otp, newPassword, role } = req.body;
  const tableName = getTableForRole(role);

  if (!tableName) return res.status(400).json({ message: "Invalid role. Please select a valid role." });
  if (!identifier) return res.status(400).json({ message: "Please enter your email address or mobile number." });
  if (!otp) return res.status(400).json({ message: "Please enter the 6-digit OTP code we sent you." });
  
  if (!passwordRegex.test(newPassword)) {
    return res.status(400).json({ message: "Your new password must be at least 8 characters, include uppercase, lowercase, a number, and a special character." });
  }

  const isEmail = identifier.includes('@');
  const altNumber = isEmail ? null : getAlternateNumber(identifier);
  const userTypes = role === 'STORE'
    ? ['Owner', 'Staff']
    : [getPasswordResetUserType(role)];
  const userTypePlaceholders = userTypes.map(() => '?').join(', ');

  try {
    const query = isEmail
      ? `SELECT * FROM PasswordReset WHERE UserType IN (${userTypePlaceholders}) AND Destination = ? AND ExpiresAt > NOW() AND IsUsed = FALSE ORDER BY CreatedAt DESC LIMIT 1`
      : `SELECT * FROM PasswordReset WHERE UserType IN (${userTypePlaceholders}) AND (Destination = ? OR Destination = ?) AND ExpiresAt > NOW() AND IsUsed = FALSE ORDER BY CreatedAt DESC LIMIT 1`;
      
    const params = isEmail
      ? [...userTypes, identifier]
      : [...userTypes, identifier, altNumber];

    const [resetResults] = await db.query(query, params);
    
    if (resetResults.length === 0) {
      return res.status(400).json({ message: "This OTP is invalid or has expired. Please request a new one." });
    }

    const resetRequest = resetResults[0];

    const isValidOTP = await bcrypt.compare(otp, resetRequest.OTPHash);
    if (!isValidOTP) {
      return res.status(400).json({ message: "That OTP code is incorrect. Please check and try again." });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(newPassword, salt);
    
    const resetUserType = resetRequest.UserType;
    const userIdColumn = resetUserType === 'Owner' ? 'OwnerID' : `${resetUserType}ID`;
    const userId = resetRequest[userIdColumn]; 

    await db.query(`UPDATE ${resetUserType} SET PasswordHash = ? WHERE ${userIdColumn} = ?`, [hashedPassword, userId]);
    await db.query(`UPDATE PasswordReset SET IsUsed = TRUE WHERE ResetID = ?`, [resetRequest.ResetID]);
    
    res.status(200).json({ message: "Password reset successfully! You can now log in with your new password." });
  } catch (error) {
    console.error("RESET PASSWORD ERROR:", error);
    res.status(500).json({ 
      message: getFriendlyError(error, "Password reset failed. Please try again."),
      debug: error.code 
    });
  }
};