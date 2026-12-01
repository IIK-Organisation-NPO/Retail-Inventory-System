const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const sendOTPEmail = async (email, otp) => {
  const mailOptions = {
    from: `"SpazaNet" <${process.env.EMAIL_USER}>`,
    to: email,
    subject: 'Verify your SpazaNet Account',
    html: `
      <h2>Welcome to SpazaNet!</h2>
      <p>Your 6-digit verification code is: <strong style="font-size: 24px;">${otp}</strong></p>
      <p>This code will expire in 15 minutes.</p>
    `
  };

  try {
    await transporter.sendMail(mailOptions);
    console.log(`📧 Real email sent to ${email}`);
  } catch (error) {
    console.error("Error sending email:", error);
    // CRITICAL FIX: Throw the error so the controller knows it failed
    throw new Error("Failed to send OTP email. Check backend server logs.");
  }
};

// General notification email (used for the owner's notification preferences)
const sendEmail = async (to, subject, message) => {
  const mailOptions = {
    from: `"SpazaNet" <${process.env.EMAIL_USER}>`,
    to,
    subject: `SpazaNet: ${subject}`,
    text: message,
    html: `
      <h2>${escapeHtml(subject)}</h2>
      <p>${escapeHtml(message).replace(/\n/g, '<br>')}</p>
      <p style="color:#777;font-size:12px;">You can change how you receive notifications under Settings in SpazaNet.</p>
    `
  };

  try {
    await transporter.sendMail(mailOptions);
    console.log(`📧 Notification email sent to ${to}`);
  } catch (error) {
    console.error("Error sending notification email:", error);
    throw new Error("Failed to send email. Check backend server logs.");
  }
};

module.exports = sendOTPEmail;
module.exports.sendEmail = sendEmail;