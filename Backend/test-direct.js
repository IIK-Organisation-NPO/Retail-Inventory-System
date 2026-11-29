require('dotenv').config();
const nodemailer = require('nodemailer');

const MY_EMAIL = process.env.EMAIL_USER;
const MY_APP_PASSWORD = process.env.EMAIL_PASS;

if (!MY_EMAIL || !MY_APP_PASSWORD) {
  console.error('Set EMAIL_USER and EMAIL_PASS in Backend/.env before running this test.');
  process.exit(1);
}

console.log(`Testing email connection for: ${MY_EMAIL}`);

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: MY_EMAIL,
    pass: MY_APP_PASSWORD
  }
});

const mailOptions = {
  from: MY_EMAIL,
  to: MY_EMAIL, // Sending to yourself
  subject: "Direct Test - SpazaNet",
  text: "If you see this email, your App Password is 100% correct."
};

transporter.sendMail(mailOptions)
  .then(() => {
    console.log("✅ SUCCESS: Email sent! Check your inbox and spam folder.");
  })
  .catch((err) => {
    console.error("❌ FAILED TO SEND:", err.message);
  });