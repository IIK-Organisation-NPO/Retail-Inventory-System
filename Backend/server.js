require('dotenv').config();
const express = require('express');
const cors = require('cors');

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
const adminSupplierRoutes = require('./routes/adminSupplierRoutes'); // <-- ADD THIS
const adminAnnouncementRoutes = require('./routes/adminAnnouncementRoutes');
const procurementRoutes = require('./routes/procurementRoutes');


const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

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
app.use('/api/admin/suppliers', adminSupplierRoutes); // <-- ADD THIS
app.use('/api/admin/announcements', adminAnnouncementRoutes);
app.use('/api/procurement', procurementRoutes);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});