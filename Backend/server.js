const express = require('express');
const cors = require('cors');
require('dotenv').config();
const db = require('./config/db');

const authRoutes = require('./routes/authRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const storeRoutes = require('./routes/storeRoutes');
const ownerRoutes = require('./routes/ownerRoutes');
const productRoutes = require('./routes/productRoutes');
const saleRoutes = require('./routes/saleRoutes');
const staffRoutes = require('./routes/staffRoutes');
const inventoryRoutes = require('./routes/inventoryRoutes');
const reportRoutes = require('./routes/reportRoutes');
const settingsRoutes = require('./routes/settingsRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const supplierRoutes = require('./routes/supplierRoutes');
const adminStoreRoutes = require('./routes/adminStoreRoutes');
const adminReportRoutes = require('./routes/adminReportRoutes');
const adminUserRoutes = require('./routes/adminUserRoutes');
const adminAuditRoutes = require('./routes/adminAuditRoutes');
const adminDashboardRoutes = require('./routes/adminDashboardRoutes');
const adminProfileRoutes = require('./routes/adminProfileRoutes');
const adminSettingsRoutes = require('./routes/adminSettingsRoutes');
const adminAnnouncementRoutes = require('./routes/adminAnnouncementRoutes');
const app = express();
const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('Origin is not allowed by CORS'));
  },
}));
app.use(express.json({ limit: '10mb' }));

app.get('/api/health', async (req, res) => {
  try {
    await db.query('SELECT 1');
    res.status(200).json({ status: 'ok' });
  } catch (error) {
    console.error('HEALTH CHECK DATABASE ERROR:', error);
    res.status(503).json({ status: 'unavailable' });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api', dashboardRoutes);
app.use('/api/stores', storeRoutes);
app.use('/api/owner', ownerRoutes);
app.use('/api/products', productRoutes);
app.use('/api/sales', saleRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/notifications', notificationRoutes);
app.use("/api/owner", require("./routes/ownerProfileRoutes"));
app.use('/api/supplier', supplierRoutes);
app.use('/api/admin/stores', adminStoreRoutes);
app.use('/api/admin/reports', adminReportRoutes);
app.use('/api/admin/users', adminUserRoutes);
app.use('/api/admin/audit-log', adminAuditRoutes);
app.use('/api/admin/dashboard', adminDashboardRoutes);
app.use('/api/admin', adminProfileRoutes);
app.use('/api/admin', adminSettingsRoutes);
app.use('/api/admin/announcements', adminAnnouncementRoutes);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});