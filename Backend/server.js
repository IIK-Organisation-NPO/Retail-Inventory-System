const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const authRoutes = require('./routes/authRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const storeRoutes = require('./routes/storeRoutes');
const ownerRoutes = require('./routes/ownerRoutes');
const productRoutes = require('./routes/productRoutes');
const saleRoutes = require('./routes/saleRoutes');
const staffRoutes = require('./routes/staffRoutes');
const inventoryRoutes = require('./routes/inventoryRoutes');
const reportRoutes = require('./routes/reportRoutes');
const ownerSettingsRoutes = require('./routes/ownerSettingsRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const ownerProfileRoutes = require('./routes/ownerProfileRoutes');
const ownerSidebarRoutes = require('./routes/ownerSidebarRoutes');
const supplierRoutes = require('./routes/supplierRoutes');
const adminSupplierRoutes = require('./routes/adminSupplierRoutes');
const adminStoreRoutes = require('./routes/adminStoreRoutes');
const adminReportRoutes = require('./routes/adminReportRoutes');
const adminUserRoutes = require('./routes/adminUserRoutes');
const adminAuditRoutes = require('./routes/adminAuditRoutes');
const adminDashboardRoutes = require('./routes/adminDashboardRoutes');
const adminProfileRoutes = require('./routes/adminProfileRoutes');
const adminSettingsRoutes = require('./routes/adminSettingsRoutes');
const adminAnnouncementRoutes = require('./routes/adminAnnouncementRoutes');
const cipcRoutes = require('./routes/cipcRoutes');
const { verifyToken, authorizeRole } = require('./middleware/authMiddleware');
const { getLastMovements } = require('./controllers/inventoryController');
const syncRoutes = require('./routes/syncRoutes'); // NEW: offline sales sync

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Uploaded files (supplier logos)
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// NEW: lets the till check that the server is reachable
app.get('/api/health', (req, res) => res.sendStatus(204));

// NEW: "Last movement" column on the stock page
app.get('/api/stock/last-movements', verifyToken, authorizeRole('STAFF', 'OWNER'), getLastMovements);

app.use('/api/auth', authRoutes);
app.use('/api/sync', syncRoutes); // NEW: keep this above app.use('/api', dashboardRoutes)
app.use('/api', dashboardRoutes);
app.use('/api/stores', storeRoutes);
app.use('/api/owner', ownerRoutes);
app.use('/api/products', productRoutes);
app.use('/api/sales', saleRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/settings', ownerSettingsRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/owner', ownerProfileRoutes);
app.use('/api/supplier', supplierRoutes);
app.use('/api/admin/suppliers', adminSupplierRoutes); // before the general /api/admin routes
app.use('/api/admin/stores', adminStoreRoutes);
app.use('/api/admin/reports', adminReportRoutes);
app.use('/api/admin/users', adminUserRoutes);
app.use('/api/admin/audit-log', adminAuditRoutes);
app.use('/api/admin/dashboard', adminDashboardRoutes);
app.use('/api/admin', adminProfileRoutes);
app.use('/api/admin', adminSettingsRoutes);
app.use('/api/admin/announcements', adminAnnouncementRoutes);
app.use('/api/owner', ownerSidebarRoutes);
app.use('/api/cipc', cipcRoutes);
app.use("/api/procurement", require("./routes/procurementRoutes"));


const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});