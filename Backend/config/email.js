const nodemailer = require('nodemailer');

// ============================================================
// STARTUP CHECK: Warn loudly if credentials are missing
// ============================================================
if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
  console.error("🚨 EMAIL_USER or EMAIL_PASS is missing from .env — emails will NOT be sent.");
  console.error("   Add these to Backend/.env:");
  console.error("     EMAIL_USER=your_email@gmail.com");
  console.error("     EMAIL_PASS=your_16_char_app_password");
} else {
  console.log(`📬 Email service configured for ${process.env.EMAIL_USER}`);
}

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

// ============================================================
// STARTUP VERIFICATION: Test the connection to Gmail
// ============================================================
transporter.verify((error) => {
  if (error) {
    console.error("🚨 Gmail connection FAILED:", error.message);
    console.error("   Most likely your EMAIL_PASS is not a valid 16-character App Password.");
    console.error("   Generate one at: https://myaccount.google.com/apppasswords");
  } else {
    console.log("✅ Gmail connection verified — OTP emails are ready to send.");
  }
});

// ============================================================
// SEND OTP EMAIL
// ============================================================
const sendOTPEmail = async (email, otp) => {
  const mailOptions = {
    from: `"SpazaNet" <${process.env.EMAIL_USER}>`,
    to: email,
    subject: 'Verify your SpazaNet Account',
    html: `
      <h2>Welcome to SpazaNet!</h2>
      <p>Your 6-digit verification code is:</p>
      <p><strong style="font-size: 28px; letter-spacing: 4px;">${otp}</strong></p>
      <p>This code will expire in 15 minutes.</p>
      <p style="color: #666; font-size: 13px;">If you did not request this code, you can safely ignore this email.</p>
    `
  };

  try {
    await transporter.sendMail(mailOptions);
    console.log(`📧 Real email sent to ${email}`);
  } catch (error) {
    console.error("Error sending email:", error);
    // Throw so the controller knows it failed and can return a proper error to the user
    throw new Error("Failed to send OTP email. Please check the backend server logs.");
  }
};

const escapeHtml = (value) => String(value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

sendOTPEmail.sendAnnouncementEmail = async (to, title, message) => {
  const safeTitle = escapeHtml(title);
  const safeMessage = escapeHtml(message).replace(/\r\n|\r|\n/g, '<br>');

  await transporter.sendMail({
    from: `"SpazaNet Admin" <${process.env.EMAIL_USER}>`,
    to,
    subject: `Announcement: ${String(title).replace(/[\r\n]+/g, ' ')}`,
    html: `
      <h2>${safeTitle}</h2>
      <p>${safeMessage}</p>
      <hr />
      <p style="color: #666; font-size: 12px;">This is an automated announcement from SpazaNet.</p>
    `,
  });
};

module.exports = sendOTPEmail;