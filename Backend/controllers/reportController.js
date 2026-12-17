// Backend/controllers/reportController.js
// Store Owner reports: Sales, Inventory and Procurement.
// Column names are read from the real tables (SHOW COLUMNS) so a small naming
// difference (Sale_id / SaleID, Store_id / StoreID ...) does not break a report.
const db = require('../config/db');

// ---------- helpers ----------------------------------------------------------

const columnCache = {};

const getColumns = async (table) => {
  if (!columnCache[table]) {
    const [rows] = await db.query(`SHOW COLUMNS FROM \`${table}\``);
    columnCache[table] = rows.map((r) => r.Field);
  }
  return columnCache[table];
};

let tableCache = null;

// Real name of the first candidate table that exists in the database, or null
const findTable = async (candidates) => {
  if (!tableCache) {
    const [rows] = await db.query('SHOW TABLES');
    tableCache = rows.map((r) => Object.values(r)[0]);
  }
  for (const name of candidates) {
    const found = tableCache.find((t) => t.toLowerCase() === name.toLowerCase());
    if (found) return found;
  }
  return null;
};

// First candidate that exists in the table (case-insensitive), or null
const pick = (columns, candidates) => {
  for (const name of candidates) {
    const found = columns.find((c) => c.toLowerCase() === name.toLowerCase());
    if (found) return found;
  }
  return null;
};

const pad = (n) => String(n).padStart(2, '0');
const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const isISODate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));

// Turns ?period=today|7|30|custom&from=&to= into { from, to, days } (inclusive days)
const getRange = (query) => {
  const { period = '7', from, to } = query;
  const today = new Date();

  if (period === 'custom' && isISODate(from) && isISODate(to) && from <= to) {
    const days = Math.round((new Date(to) - new Date(from)) / 86400000) + 1;
    if (days <= 366) return { from, to, days };
  }

  if (period === 'today') {
    const t = toISO(today);
    return { from: t, to: t, days: 1 };
  }

  const days = period === '30' ? 30 : 7;
  const start = new Date();
  start.setDate(start.getDate() - (days - 1));
  return { from: toISO(start), to: toISO(today), days };
};

// SQL piece: column is on or after `from` and on or before the end of `to`
const inRange = (column) => `${column} >= ? AND ${column} < DATE_ADD(?, INTERVAL 1 DAY)`;

// ---------- SALES REPORT -----------------------------------------------------

exports.getSalesReport = async (req, res) => {
  const { storeId } = req.query;
  const range = getRange(req.query);

  try {
    const s = await getColumns('sales');
    const idCol = pick(s, ['Sale_id', 'SaleID']);
    const storeCol = pick(s, ['Store_id', 'StoreID']);
    const dateCol = pick(s, ['SaleDateTime', 'SaleDate', 'CreatedAt']);
    const amountCol = pick(s, ['TotalAmount']);
    const payCol = pick(s, ['PaymentMethod', 'Payment_method', 'PaymentType']);

    if (!idCol || !storeCol || !dateCol || !amountCol) {
      return res.status(500).json({ message: 'The sales table is missing a column the report needs.' });
    }

    // The sale items table name differs between databases (salesitem, saleitems ...)
    const itemsTable = await findTable([
      'salesitem', 'salesitems', 'saleitem', 'saleitems', 'sales_item', 'sale_items', 'sales_items',
    ]);
    const si = itemsTable ? await getColumns(itemsTable) : [];
    const siSale = pick(si, ['Sale_id', 'SaleID']);
    const siProduct = pick(si, ['ProductID', 'Product_id']);
    const siQty = pick(si, ['Quantity']);

    const where = `${storeCol} = ? AND ${inRange(dateCol)}`;
    const params = [storeId, range.from, range.to];

    // 1. Summary
    const [[summary]] = await db.query(
      `SELECT COALESCE(SUM(${amountCol}), 0) AS totalSales,
              COUNT(${idCol}) AS totalTransactions,
              COALESCE(AVG(${amountCol}), 0) AS averageSale
         FROM sales
        WHERE ${where}`,
      params
    );

    // 2. Sales per day (weekday name for a week or less, "05 Dec" for longer ranges)
    const dayFormat = range.days <= 7 ? '%a' : '%d %b';
    const [chartData] = await db.query(
      `SELECT DATE_FORMAT(${dateCol}, '${dayFormat}') AS day,
              SUM(${amountCol}) AS amount
         FROM sales
        WHERE ${where}
        GROUP BY DATE(${dateCol}), DATE_FORMAT(${dateCol}, '${dayFormat}')
        ORDER BY DATE(${dateCol}) ASC`,
      params
    );

    // 3. Top products
    let topProducts = [];
    if (itemsTable && siSale && siProduct && siQty) {
      [topProducts] = await db.query(
        `SELECT p.ProductName AS name, SUM(si.${siQty}) AS units
           FROM \`${itemsTable}\` si
           JOIN products p ON si.${siProduct} = p.ProductID
           JOIN sales s ON si.${siSale} = s.${idCol}
          WHERE s.${storeCol} = ? AND ${inRange(`s.${dateCol}`)}
          GROUP BY p.ProductID, p.ProductName
          ORDER BY units DESC
          LIMIT 5`,
        params
      );
    }

    // 4. Payment methods (only if the sales table stores one)
    let payments = [];
    if (payCol) {
      [payments] = await db.query(
        `SELECT ${payCol} AS method, SUM(${amountCol}) AS amount
           FROM sales
          WHERE ${where}
          GROUP BY ${payCol}`,
        params
      );
    }

    return res.status(200).json({ summary, chartData, topProducts, payments });
  } catch (error) {
    console.error('SALES REPORT ERROR:', error);
    return res.status(500).json({ message: 'Could not load the sales report.' });
  }
};

// ---------- INVENTORY REPORT -------------------------------------------------
// Inventory is a snapshot of stock right now, so the period does not apply.

exports.getInventoryReport = async (req, res) => {
  const { storeId } = req.query;
  try {
    const [[summary]] = await db.query(
      `SELECT
         COUNT(i.ProductID) AS totalProducts,
         COALESCE(SUM(i.Quantity * p.UnitCost), 0) AS inventoryValue,
         COALESCE(SUM(CASE WHEN i.Quantity <= i.ReorderLevel AND i.Quantity > 0 THEN 1 ELSE 0 END), 0) AS lowStock,
         COALESCE(SUM(CASE WHEN i.Quantity = 0 THEN 1 ELSE 0 END), 0) AS outOfStock
       FROM inventory i
       JOIN products p ON i.ProductID = p.ProductID
       WHERE i.StoreID = ?`,
      [storeId]
    );

    const [lowStockItems] = await db.query(
      `SELECT p.ProductName AS name, i.Quantity AS quantity
         FROM inventory i
         JOIN products p ON i.ProductID = p.ProductID
        WHERE i.StoreID = ? AND i.Quantity <= i.ReorderLevel
        ORDER BY i.Quantity ASC
        LIMIT 5`,
      [storeId]
    );

    return res.status(200).json({ summary, lowStockItems });
  } catch (error) {
    console.error('INVENTORY REPORT ERROR:', error);
    return res.status(500).json({ message: 'Could not load the inventory report.' });
  }
};

// ---------- PROCUREMENT REPORT -----------------------------------------------
// purchaserequest      : RequestID, StoreID, RequestDate, Status
// purchaserequestitem  : Request_id, ProductID, Quantity, Demand_id, AcceptedQuote_id
// aggregateddemand     : Demand_id, ProductID, TotalQuantity, Status
// supplierquotes       : QuoteID, SupplierID, RequestID, Demand_id, QuoteDate, UnitPrice, DeliveryDate, Status
// supplier             : SupplierID, CompanyName

// A request in one of these statuses is finished, so it is not "open"
const CLOSED_REQUEST_STATUSES = [
  'completed', 'closed', 'cancelled', 'canceled', 'delivered', 'fulfilled', 'rejected', 'declined',
];

// Supplier performance: only possible when purchaseorders points at the accepted quote.
// Returns [{ supplier, orders, delivered }] for this store's accepted quotes.
const getSupplierPerformance = async (storeId) => {
  try {
    const po = await getColumns('purchaseorders');
    const poQuote = pick(po, ['QuoteID', 'Quote_id', 'SupplierQuoteID', 'SupplierQuote_id']);
    const poStatus = pick(po, ['Status']);
    if (!poQuote || !poStatus) return [];

    const [rows] = await db.query(
      `SELECT s.CompanyName AS supplier,
              COUNT(*) AS orders,
              COALESCE(SUM(CASE WHEN po.${poStatus} = 'Delivered' THEN 1 ELSE 0 END), 0) AS delivered
         FROM purchaserequestitem i
         JOIN purchaserequest r ON r.RequestID = i.Request_id
         JOIN purchaseorders po ON po.${poQuote} = i.AcceptedQuote_id
         JOIN supplierquotes q ON q.QuoteID = i.AcceptedQuote_id
         JOIN supplier s ON s.SupplierID = q.SupplierID
        WHERE r.StoreID = ? AND i.AcceptedQuote_id IS NOT NULL
        GROUP BY s.SupplierID, s.CompanyName
        ORDER BY delivered DESC, orders DESC`,
      [storeId]
    );
    return rows.map((r) => ({
      supplier: r.supplier,
      orders: Number(r.orders),
      delivered: Number(r.delivered),
    }));
  } catch (err) {
    console.error('SUPPLIER PERFORMANCE ERROR:', err.message);
    return [];
  }
};

// Purchase trends: units ordered per month over the last 6 months.
// Only returned once the store has at least 3 orders (accepted quotes).
const getPurchaseTrends = async (storeId) => {
  const [rows] = await db.query(
    `SELECT DATE_FORMAT(r.RequestDate, '%Y-%m') AS month,
            SUM(i.Quantity) AS units,
            COUNT(*) AS orders
       FROM purchaserequestitem i
       JOIN purchaserequest r ON r.RequestID = i.Request_id
      WHERE r.StoreID = ?
        AND i.AcceptedQuote_id IS NOT NULL
        AND r.RequestDate >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH)
      GROUP BY DATE_FORMAT(r.RequestDate, '%Y-%m')
      ORDER BY month ASC`,
    [storeId]
  );
  const totalOrders = rows.reduce((sum, r) => sum + Number(r.orders), 0);
  if (totalOrders < 3) return [];
  return rows.map((r) => ({ month: r.month, units: Number(r.units) }));
};

exports.getProcurementReport = async (req, res) => {
  const { storeId } = req.query;
  const range = getRange(req.query);

  try {
    // These two do not depend on the chosen period
    const [performance, trends] = await Promise.all([
      getSupplierPerformance(storeId),
      getPurchaseTrends(storeId),
    ]);

    const emptyReport = {
      summary: { openRequests: 0, quotesReceived: 0, topQuotedProduct: null },
      focus: null,
      products: [],
      quotes: [],
      performance,
      trends,
    };

    // --- this store's requests in the chosen period ---
    const [requests] = await db.query(
      `SELECT RequestID AS id, Status AS status
         FROM purchaserequest
        WHERE StoreID = ? AND ${inRange('RequestDate')}`,
      [storeId, range.from, range.to]
    );

    const openRequests = requests.filter(
      (r) => !CLOSED_REQUEST_STATUSES.includes(String(r.status).toLowerCase())
    ).length;

    const requestIds = requests.map((r) => r.id);
    if (requestIds.length === 0) return res.status(200).json(emptyReport);

    // --- the products on those requests ---
    const [items] = await db.query(
      `SELECT i.Request_id AS requestId, i.ProductID AS productId, i.Quantity AS quantity,
              i.Demand_id AS demandId, i.AcceptedQuote_id AS acceptedQuoteId,
              p.ProductName AS name
         FROM purchaserequestitem i
         JOIN products p ON p.ProductID = i.ProductID
        WHERE i.Request_id IN (?)`,
      [requestIds]
    );

    const byProduct = new Map();
    items.forEach((row) => {
      if (!byProduct.has(row.productId)) {
        byProduct.set(row.productId, {
          productId: row.productId,
          name: row.name,
          yourUnits: 0,
          requestIds: new Set(),
          demandIds: new Set(),
          hasAcceptedQuote: false,
        });
      }
      const entry = byProduct.get(row.productId);
      entry.yourUnits += Number(row.quantity) || 0;
      entry.requestIds.add(row.requestId);
      if (row.demandId) entry.demandIds.add(row.demandId);
      if (row.acceptedQuoteId) entry.hasAcceptedQuote = true;
    });

    const productIds = [...byProduct.keys()];

    // --- combined demand (all stores) for the demand rows these items belong to ---
    const itemDemandIds = [...new Set(items.map((i) => i.demandId).filter(Boolean))];
    const demandUnits = new Map(); // demandId -> TotalQuantity

    if (itemDemandIds.length > 0) {
      const [rows] = await db.query(
        'SELECT Demand_id AS demandId, TotalQuantity AS units FROM aggregateddemand WHERE Demand_id IN (?)',
        [itemDemandIds]
      );
      rows.forEach((row) => demandUnits.set(row.demandId, Number(row.units) || 0));
    }

    // Items with no Demand_id yet: use the newest combined demand for that product
    const productsWithoutDemand = productIds.filter((id) => byProduct.get(id).demandIds.size === 0);
    if (productsWithoutDemand.length > 0) {
      const [rows] = await db.query(
        `SELECT Demand_id AS demandId, ProductID AS productId, TotalQuantity AS units
           FROM aggregateddemand
          WHERE ProductID IN (?)
          ORDER BY CreatedAt DESC`,
        [productsWithoutDemand]
      );
      const seen = new Set();
      rows.forEach((row) => {
        if (seen.has(row.productId)) return;
        seen.add(row.productId);
        byProduct.get(row.productId).demandIds.add(row.demandId);
        demandUnits.set(row.demandId, Number(row.units) || 0);
      });
    }

    // --- supplier quotes on those requests / demands, received in the period ---
    const allDemandIds = [...demandUnits.keys()];
    const quoteConditions = ['q.RequestID IN (?)'];
    const quoteParams = [requestIds];
    if (allDemandIds.length > 0) {
      quoteConditions.push('q.Demand_id IN (?)');
      quoteParams.push(allDemandIds);
    }

    const [quotes] = await db.query(
      `SELECT q.QuoteID AS id, q.RequestID AS requestId, q.Demand_id AS demandId,
              q.UnitPrice AS unitPrice, DATE_FORMAT(q.DeliveryDate, '%Y-%m-%d') AS deliveryDate, q.Status AS status,
              s.CompanyName AS supplier
         FROM supplierquotes q
         LEFT JOIN supplier s ON s.SupplierID = q.SupplierID
        WHERE (${quoteConditions.join(' OR ')})
          AND q.Status <> 'Withdrawn'
          AND ${inRange('q.QuoteDate')}`,
      [...quoteParams, range.from, range.to]
    );

    const quotesForProduct = (entry) =>
      quotes.filter((q) => entry.requestIds.has(q.requestId) || entry.demandIds.has(q.demandId));

    // --- one row per product ---
    const products = [...byProduct.values()].map((entry) => {
      const quoteCount = new Set(quotesForProduct(entry).map((q) => q.id)).size;

      let combinedUnits = 0;
      entry.demandIds.forEach((id) => {
        combinedUnits += demandUnits.get(id) || 0;
      });
      if (combinedUnits < entry.yourUnits) combinedUnits = entry.yourUnits;

      let status = 'Waiting for quotes';
      if (entry.hasAcceptedQuote) status = 'Quote accepted';
      else if (quoteCount > 0) status = 'Quotes received';

      return {
        productId: entry.productId,
        name: entry.name,
        yourUnits: entry.yourUnits,
        combinedUnits,
        quotes: quoteCount,
        status,
      };
    });

    products.sort((a, b) => b.combinedUnits - a.combinedUnits);

    // --- the product the cards and the quotes table focus on:
    //     the one with the most quotes, otherwise the one with the most demand ---
    const topQuoted = products.filter((p) => p.quotes > 0).sort((a, b) => b.quotes - a.quotes)[0];
    const focusProduct = topQuoted || products[0];
    const focusEntry = byProduct.get(focusProduct.productId);

    // units each store asked for on the focus product (this store first, no store names)
    let storeUnits = [focusProduct.yourUnits];
    const focusDemandIds = [...focusEntry.demandIds];
    if (focusDemandIds.length > 0) {
      const [rows] = await db.query(
        `SELECT r.StoreID AS storeId, SUM(i.Quantity) AS units
           FROM purchaserequestitem i
           JOIN purchaserequest r ON r.RequestID = i.Request_id
          WHERE i.ProductID = ? AND i.Demand_id IN (?)
          GROUP BY r.StoreID`,
        [focusProduct.productId, focusDemandIds]
      );
      const mine = rows.find((r) => String(r.storeId) === String(storeId));
      const others = rows
        .filter((r) => String(r.storeId) !== String(storeId))
        .map((r) => Number(r.units))
        .sort((a, b) => b - a);
      storeUnits = [mine ? Number(mine.units) : focusProduct.yourUnits, ...others];
    }

    const focus = {
      name: focusProduct.name,
      yourUnits: focusProduct.yourUnits,
      combinedUnits: focusProduct.combinedUnits,
      share:
        focusProduct.combinedUnits > 0
          ? Math.round((focusProduct.yourUnits / focusProduct.combinedUnits) * 100)
          : 0,
      storeUnits,
      storeCount: storeUnits.length,
    };

    // --- supplier quotes shown in the table: cheapest first ---
    const seenQuotes = new Set();
    const focusQuotes = quotesForProduct(focusEntry)
      .filter((q) => {
        if (seenQuotes.has(q.id)) return false;
        seenQuotes.add(q.id);
        return true;
      })
      .sort((a, b) => Number(a.unitPrice || Infinity) - Number(b.unitPrice || Infinity))
      .slice(0, 5)
      .map((q) => ({
        supplier: q.supplier || 'Supplier',
        unitPrice: q.unitPrice === null ? null : Number(q.unitPrice),
        deliveryDate: q.deliveryDate,
        status: q.status,
      }));

    return res.status(200).json({
      summary: {
        openRequests,
        quotesReceived: new Set(quotes.map((q) => q.id)).size,
        topQuotedProduct: topQuoted ? topQuoted.name : null,
      },
      focus,
      products: products.map(({ productId, ...rest }) => rest),
      quotes: focusQuotes,
      performance,
      trends,
    });
  } catch (error) {
    console.error('PROCUREMENT REPORT ERROR:', error);
    return res.status(500).json({ message: 'Could not load the procurement report.' });
  }
};