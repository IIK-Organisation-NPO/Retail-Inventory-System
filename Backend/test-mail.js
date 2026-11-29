require('dotenv').config();
const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

transporter.sendMail({
  from: process.env.EMAIL_USER,
  to: "your_personal_email@gmail.com", // <--- PUT YOUR REAL EMAIL HERE
  subject: "TEST OTP: 123456",
  text: "If you see this, Nodemailer is working perfectly."
}).then(() => console.log("✅ SUCCESS: Email Sent!"))
  .catch(err => console.error("❌ FAILED:", err.message));