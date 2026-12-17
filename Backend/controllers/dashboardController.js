const db = require('../config/db');
const { buildLast7Days } = require('../services/dashboardService');

// --- Procurement rules (keep these the same as procurementController.js) ---
const REQUEST_OPEN_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
const CLOSED_ORDER_STATUSES = ['Declined', 'Dispatched', 'Delivered'];

// What the store owner sees for each purchaseorders.Status the supplier sets
const ORDER_STAGE_LABELS = {
  Pending: 'Ordered',
  Accepted: 'Confirmed',
  Dispatched: 'Dispatched',
  Delivered: 'Delivered',
  Declined: "Can't supply",
};
const orderStageLabel = (orderStatus) => ORDER_STAGE_LABELS[orderStatus] || 'Ordered';

const closesAt = (requestDate) =>
  new Date(new Date(requestDate).getTime() + REQUEST_OPEN_DAYS * DAY_MS);

const isQuoteClosed = (quote) =>
  quote.QuoteStatus === 'Declined' || CLOSED_ORDER_STATUSES.includes(quote.OrderStatus);

// Only for old rows saved before purchaserequestitem.Demand_id existed
const DEMAND_FOR_REQUEST_SQL = `
  (SELECT ad.Demand_id FROM aggregateddemand ad
    WHERE ad.ProductID = pri.ProductID AND ad.CreatedAt <= pr.RequestDate
    ORDER BY ad.CreatedAt DESC, ad.Demand_id DESC LIMIT 1)`;
const DEMAND_ID_SQL = `COALESCE(pri.Demand_id, ${DEMAND_FOR_REQUEST_SQL})`;

// --- Column detection ---
// The sales tables have been named differently over time (Sale_id / SaleID,
// SaleDateTime / SaleDate ...). Read the real column names once and reuse them.
const columnCache = new Map();
const getColumns = async (table) => {
  if (columnCache.has(table)) return columnCache.get(table);
  const [rows] = await db.query(`SHOW COLUMNS FROM \`${table}\``);
  const cols = new Set(rows.map((row) => row.Field));
  columnCache.set(table, cols);
  return cols;
};
const pick = (cols, candidates) => candidates.find((name) => cols.has(name)) || null;

const getSalesSchema = async () => {
  const cols = await getColumns('sales');
  const storeCol = pick(cols, ['Store_id', 'StoreID']);
  const dateCol = pick(cols, ['SaleDateTime', 'SaleDate']);
  const idCol = pick(cols, ['Sale_id', 'SaleID']);
  if (!storeCol || !dateCol || !idCol) {
    throw new Error('sales table is missing its store, date or id column');
  }
  return { storeCol, dateCol, idCol };
};

const getSaleItemsSchema = async () => {
  for (const table of ['salesitem', 'saleitems']) {
    try {
      const cols = await getColumns(table);
      const saleCol = pick(cols, ['Sale_id', 'SaleID']);
      const productCol = pick(cols, ['ProductID', 'Product_id']);
      const qtyCol = pick(cols, ['Quantity']);
      if (saleCol && productCol && qtyCol) return { table, saleCol, productCol, qtyCol };
    } catch (e) {
      // This table name does not exist, try the next one
    }
  }
  throw new Error('sale items table not found');
};

// --- Procurement summary for the dashboard ---
// Same rules as the Procurement page, so the numbers always agree with it.
const getProcurementSummary = async (storeId) => {
  const [rows] = await db.query(
    `SELECT pr.RequestID, pr.RequestDate, pr.Status, pri.Quantity, pri.AcceptedQuote_id,
            p.ProductName, ad.TotalQuantity, ad.UnitOfMeasure,
            ${DEMAND_ID_SQL} AS DemandID
       FROM purchaserequest pr
       JOIN purchaserequestitem pri ON pri.Request_id = pr.RequestID
       JOIN products p ON p.ProductID = pri.ProductID
       LEFT JOIN aggregateddemand ad ON ad.Demand_id = ${DEMAND_ID_SQL}
      WHERE pr.StoreID = ?
      ORDER BY pr.RequestDate DESC, pr.RequestID DESC`,
    [storeId]
  );

  const demandIds = [...new Set(rows.map((row) => row.DemandID).filter(Boolean))];
  let quoteRows = [];
  if (demandIds.length > 0) {
    [quoteRows] = await db.query(
      `SELECT q.QuoteID, q.Demand_id, q.Status AS QuoteStatus, o.Status AS OrderStatus
         FROM supplierquotes q
         LEFT JOIN purchaseorders o
                ON o.SupplierID = q.SupplierID AND o.Demand_id = q.Demand_id
        WHERE q.Demand_id IN (?) AND q.UnitPrice IS NOT NULL`,
      [demandIds]
    );
  }

  const now = Date.now();
  let openRequests = 0;
  let newQuotesCount = 0;

  const withUnit = (amount, unit) => `${amount ?? 0}${unit ? ` ${unit}` : ''}`;

  const all = rows.map((row) => {
    const openQuotes = quoteRows.filter(
      (quote) => quote.Demand_id === row.DemandID && !isQuoteClosed(quote)
    );

    // Open -> Quoted -> Ordered / Confirmed / Dispatched / Delivered / Can't supply, or Closed
    let status = 'Open';
    if (row.Status === 'Ordered') {
      const accepted = quoteRows.find((quote) => quote.QuoteID === row.AcceptedQuote_id);
      status = orderStageLabel(accepted ? accepted.OrderStatus : null);
    } else if (row.Status !== 'Pending' || closesAt(row.RequestDate).getTime() < now) {
      status = 'Closed';
    } else {
      openRequests += 1;
      newQuotesCount += openQuotes.length;
      if (openQuotes.length > 0) status = 'Quoted';
    }

    return {
      product: row.UnitOfMeasure ? `${row.ProductName} · ${row.UnitOfMeasure}` : row.ProductName,
      myRequest: withUnit(row.Quantity, row.UnitOfMeasure),
      combinedDemand: withUnit(row.TotalQuantity ?? row.Quantity, row.UnitOfMeasure),
      status,
    };
  });

  return { rows: all.slice(0, 8), openRequests, newQuotesCount };
};

// --- ADMIN DASHBOARD ---
exports.getAdminDashboard = async (req, res) => {
  try {
    const [owners] = await db.query('SELECT COUNT(*) AS total FROM Owner');
    const [suppliers] = await db.query('SELECT COUNT(*) AS total FROM Supplier');

    let totalStores = 0;
    try {
      const [stores] = await db.query('SELECT COUNT(*) AS total FROM STORES');
      totalStores = stores[0].total;
    } catch (e) {
      // Ignore if Stores table doesn't exist yet
    }

    res.status(200).json({
      message: "Welcome to the Admin Dashboard",
      stats: {
        totalOwners: owners[0].total,
        totalSuppliers: suppliers[0].total,
        totalStores: totalStores
      }
    });
  } catch (error) {
    console.error("ADMIN DASHBOARD ERROR:", error);
    res.status(500).json({ message: "Error fetching admin stats" });
  }
};

// --- OWNER DASHBOARD ---
exports.getOwnerDashboard = async (req, res) => {
  try {
    const ownerId = req.user.id;

    // 1. The frontend must say which store (?storeId=1).
    const storeId = Number(req.query.storeId);
    if (!Number.isInteger(storeId) || storeId <= 0) {
      return res.status(400).json({ message: "A valid storeId is required" });
    }

    // 2. Fetch Owner Profile
    const [ownerResults] = await db.query('SELECT Name, Surname, Email FROM owner WHERE OwnerID = ?', [ownerId]);
    if (ownerResults.length === 0) return res.status(404).json({ message: "Owner not found" });
    const owner = ownerResults[0];

    // 3. Make sure this store belongs to this owner
    const [storeRes] = await db.query(
      'SELECT StoreName, Status FROM stores WHERE StoreID = ? AND OwnerID = ?',
      [storeId, ownerId]
    );
    if (storeRes.length === 0) return res.status(404).json({ message: "Store not found" });

    // 4. Safe defaults
    let dashboardData = {
      storeName: storeRes[0].StoreName,
      storeStatus: storeRes[0].Status,
      alerts: { lowStockCount: 0, newQuotesCount: 0 },
      stats: {
        todaySales: 0,
        todayTransactions: 0,
        inventoryValue: 0,
        productCount: 0,
        lowStockCount: 0,
        openRequests: 0
      },
      salesData: buildLast7Days([]),
      topSelling: [],
      lowStock: [],
      staff: [],
      procurement: []
    };

    // 5. Inventory stats (value is stock on hand at cost price)
    try {
      const [inventory] = await db.query(
        `SELECT
          COUNT(i.InventoryID) AS totalProducts,
          COALESCE(SUM(i.Quantity * p.UnitCost), 0) AS totalValue,
          COALESCE(SUM(CASE WHEN i.Quantity <= i.ReorderLevel THEN 1 ELSE 0 END), 0) AS lowStock
         FROM inventory i
         JOIN products p ON i.ProductID = p.ProductID
         WHERE i.StoreID = ?`,
        [storeId]
      );
      dashboardData.stats.inventoryValue = Number(inventory[0].totalValue);
      dashboardData.stats.productCount = inventory[0].totalProducts;
      dashboardData.stats.lowStockCount = Number(inventory[0].lowStock);
      dashboardData.alerts.lowStockCount = Number(inventory[0].lowStock);
    } catch (e) { console.log("Inventory query failed:", e.message); }

    // 6-8. Sales: today's totals, last 7 days chart and top sellers
    let salesSchema = null;
    try {
      salesSchema = await getSalesSchema();
    } catch (e) { console.log("Sales schema check failed:", e.message); }

    if (salesSchema) {
      const { storeCol, dateCol, idCol } = salesSchema;

      // 6. Today's sales
      try {
        const [todayStats] = await db.query(
          `SELECT COUNT(*) AS transactions, COALESCE(SUM(TotalAmount), 0) AS sales
           FROM sales
           WHERE \`${storeCol}\` = ? AND \`${dateCol}\` >= CURDATE()
             AND \`${dateCol}\` < CURDATE() + INTERVAL 1 DAY`,
          [storeId]
        );
        dashboardData.stats.todayTransactions = Number(todayStats[0].transactions);
        dashboardData.stats.todaySales = Number(todayStats[0].sales);
      } catch (e) { console.log("Today's sales query failed:", e.message); }

      // 7. Last 7 days chart
      try {
        const [salesChart] = await db.query(
          `SELECT DATE_FORMAT(\`${dateCol}\`, '%Y-%m-%d') AS date, SUM(TotalAmount) AS amount
           FROM sales
           WHERE \`${storeCol}\` = ? AND \`${dateCol}\` >= CURDATE() - INTERVAL 6 DAY
           GROUP BY date`,
          [storeId]
        );
        dashboardData.salesData = buildLast7Days(salesChart);
      } catch (e) { console.log("Sales chart query failed:", e.message); }

      // 8. Top selling today
      try {
        const items = await getSaleItemsSchema();
        const [topSelling] = await db.query(
          `SELECT CONCAT(p.ProductName, IF(u.UnitName IS NULL, '', CONCAT(' · ', u.UnitName))) AS product,
                  SUM(si.\`${items.qtyCol}\`) AS sold
           FROM \`${items.table}\` si
           JOIN products p ON si.\`${items.productCol}\` = p.ProductID
           LEFT JOIN unitofmeasure u ON u.UnitOfMeasureID = p.UnitOfMeasure
           JOIN sales s ON si.\`${items.saleCol}\` = s.\`${idCol}\`
           WHERE s.\`${storeCol}\` = ? AND s.\`${dateCol}\` >= CURDATE()
             AND s.\`${dateCol}\` < CURDATE() + INTERVAL 1 DAY
           GROUP BY p.ProductID, p.ProductName, u.UnitName
           ORDER BY sold DESC LIMIT 3`,
          [storeId]
        );
        dashboardData.topSelling = topSelling.map((t) => ({ ...t, sold: Number(t.sold) }));
      } catch (e) { console.log("Top selling query failed:", e.message); }
    }

    // 9. Low stock products
    try {
      const [lowStock] = await db.query(
        `SELECT CONCAT(p.ProductName, IF(u.UnitName IS NULL, '', CONCAT(' · ', u.UnitName))) AS product,
                i.Quantity AS inStock, i.ReorderLevel AS reorder
         FROM inventory i
         JOIN products p ON i.ProductID = p.ProductID
         LEFT JOIN unitofmeasure u ON u.UnitOfMeasureID = p.UnitOfMeasure
         WHERE i.StoreID = ? AND i.Quantity <= i.ReorderLevel
         ORDER BY i.Quantity ASC LIMIT 5`,
        [storeId]
      );
      dashboardData.lowStock = lowStock.map((p) => ({
        ...p,
        status: Number(p.inStock) === 0 ? 'Out of stock' : 'Low'
      }));
    } catch (e) { console.log("Low stock query failed:", e.message); }

    // 10. Staff list (the staff table has RoleID, the role name is in the role table)
    try {
      const [staffResults] = await db.query(
        `SELECT
           s.StaffID AS id,
           s.Name AS name,
           s.Surname AS surname,
           s.MobileNumber AS mobile,
           r.RoleName AS role,
           su.IsActive AS storeActive,
           s.IsActive AS accountActive
         FROM staff s
         INNER JOIN storeusers su ON s.StaffID = su.StaffID
         LEFT JOIN role r ON r.RoleID = s.RoleID
         WHERE su.StoreID = ?
         ORDER BY s.Name, s.Surname`,
        [storeId]
      );

      dashboardData.staff = staffResults.map((s) => ({
        id: s.id,
        name: s.name,
        surname: s.surname,
        mobile: s.mobile,
        role: s.role || 'Staff',
        status: s.storeActive && s.accountActive ? 'Active' : 'Disabled'
      }));
    } catch (e) { console.log("Staff query failed:", e.message); }

    // 11. Procurement: open requests, new quotes and the network table
    try {
      const procurement = await getProcurementSummary(storeId);
      dashboardData.procurement = procurement.rows;
      dashboardData.stats.openRequests = procurement.openRequests;
      dashboardData.alerts.newQuotesCount = procurement.newQuotesCount;
    } catch (e) { console.log("Procurement query failed:", e.message); }

    // 12. Send the combined response
    res.status(200).json({
      message: `Welcome back, ${owner.Name}!`,
      profile: {
        fullName: `${owner.Name} ${owner.Surname}`,
        email: owner.Email,
        storeName: dashboardData.storeName
      },
      dashboardData: dashboardData
    });

  } catch (error) {
    console.error("OWNER DASHBOARD ERROR:", error);
    res.status(500).json({ message: "Database error" });
  }
};