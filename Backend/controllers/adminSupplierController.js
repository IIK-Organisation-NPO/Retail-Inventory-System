// Backend/controllers/adminSupplierController.js
const db = require('../config/db');

// Helper to safely parse JSON or fallback to splitting comma-separated strings
const parseSafeJSON = (val, fallback) => {
  if (!val) return fallback;
  if (Array.isArray(val)) return val;
  try {
    // Try parsing as JSON first (if it was saved correctly in earlier steps)
    const parsed = JSON.parse(val);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch (e) {
    // If JSON.parse fails, assume it's a comma-separated string (like "Hardware,Drinks")
    if (typeof val === 'string') {
      return val.split(',').map(item => item.trim()).filter(Boolean);
    }
    return fallback;
  }
};

// GET /api/admin/suppliers
exports.getAllSuppliers = async (req, res) => {
  try {
    const [suppliers] = await db.query(`
      SELECT 
        SupplierID as id,
        CompanyName as name,
        COALESCE(NULLIF(ApplicationContactPerson, ''), CONCAT(Name, ' ', Surname)) as contactPerson,
        CategoriesJSON as categories,
        DeliveryAreasJSON as deliveryAreas,
        Status as status,
        RegistrationNumber as registrationNumber,
        CompanyName as registeredName,
        CompanyType as companyType,
        RegistrationDate as registered,
        CipcStatus as cipcStatus,
        Website as website,
        COALESCE(NULLIF(ApplicationContactMobile, ''), MobileNumber) as mobile,
        COALESCE(NULLIF(ApplicationContactEmail, ''), Email) as email,
        RegisteredAddress as registeredAddress,
        BusinessAddress as businessAddress,
        PostalAddress as postalAddress,
        HistoryJSON as history
      FROM supplier
      ORDER BY CreatedAt DESC
    `);

    // Parse JSON columns using the safe helper
    const formatted = suppliers.map(s => {
      const parsedCategories = parseSafeJSON(s.categories, []);
      const parsedAreas = parseSafeJSON(s.deliveryAreas, []);
      const parsedHistory = parseSafeJSON(s.history, []);

      return {
        ...s,
        categories: parsedCategories,
        deliveryAreas: parsedAreas,
        history: parsedHistory,
        deliveryAreasSummary: `${parsedAreas.length} areas`
      };
    });

    res.status(200).json(formatted);
  } catch (error) {
    console.error("GET ALL SUPPLIERS ERROR:", error);
    res.status(500).json({ message: "Database error" });
  }
};

// PUT /api/admin/suppliers/:id/status
exports.updateSupplierStatus = async (req, res) => {
  const { id } = req.params;
  const { status, action, detail } = req.body;
  let connection;

  try {
    connection = await db.getConnection();
    await connection.beginTransaction();

    const [[supplier]] = await connection.query(
      'SELECT HistoryJSON, Status FROM supplier WHERE SupplierID = ? FOR UPDATE',
      [id]
    );
    if (!supplier) {
      await connection.rollback();
      return res.status(404).json({ message: "Supplier not found" });
    }

    let history = parseSafeJSON(supplier.HistoryJSON, []);
    history.unshift({ title: action, detail: detail, date: new Date().toISOString() });

    const isActive = status === 'Approved' ? 1 : 0;
    await connection.query(
      'UPDATE supplier SET Status = ?, IsActive = ?, HistoryJSON = ? WHERE SupplierID = ?',
      [status, isActive, JSON.stringify(history), id]
    );

    if (
      ['Approved', 'Rejected'].includes(status) &&
      supplier.Status !== status
    ) {
      const isApproved = status === 'Approved';
      await connection.query(
        `INSERT INTO Notifications (SupplierID, Type, Title, Message)
         VALUES (?, 'system', ?, ?)`,
        [
          id,
          `Supplier application ${status.toLowerCase()}`,
          isApproved
            ? 'Your supplier application has been approved. You can now browse demand requests and submit quotations.'
            : `Your supplier application was rejected.${detail ? ` Reason: ${detail}` : ' Please contact support for more information.'}`,
        ]
      );
    }

    await connection.commit();
    res.status(200).json({ message: "Supplier status updated successfully" });
  } catch (error) {
    if (connection) await connection.rollback().catch(() => {});
    console.error("UPDATE SUPPLIER STATUS ERROR:", error);
    res.status(500).json({ message: "Database error" });
  } finally {
    if (connection) connection.release();
  }
};