const db = require('../config/db');

const ACTION_LABELS = {
  STORE_APPROVED:  'Store approved',
  STORE_REJECTED:  'Store rejected',
  STORE_SUSPENDED: 'Store suspended',
  USER_DISABLED:   'User disabled',
  USER_ENABLED:    'User enabled',
  USER_LOGIN:      'Login',
};

// Days for each range option (null = all time).
const RANGES = { '7': 7, '30': 30, '90': 90, all: null };

const EXPORT_LIMIT = 5000;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

const USER_SOURCES = [
  { type: 'admin',    table: 'admin',    idColumn: 'AdminID',    alias: 'a'  },
  { type: 'owner',    table: 'owner',    idColumn: 'OwnerID',    alias: 'o'  },
  { type: 'staff',    table: 'staff',    idColumn: 'StaffID',    alias: 'sf' },
  { type: 'supplier', table: 'supplier', idColumn: 'SupplierID', alias: 'sp' },
];

const ROLE_LABELS = {
  admin:    'Admin',
  owner:    'Store Owner',
  staff:    'Store Staff',
  supplier: 'Supplier',
};

// ---------------------------------------------------------------------------
// auditlog column discovery
// The real column names are read from the database once, so this file keeps
// working whether they are called AdminID, Admin_id, etc.
// ---------------------------------------------------------------------------
const normalize = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
const SAFE_NAME = /^[A-Za-z0-9_]+$/;

let contextCache = null;

const buildContext = (byKey) => {
  const c = {
    id:          byKey.auditlogid || 'AuditLogID',
    action:      byKey.action      || 'Action',
    description: byKey.description || null,
    createdAt:   byKey.createdat   || 'CreatedAt',
    admin:       byKey.adminid    || null,
    owner:       byKey.ownerid    || null,
    staff:       byKey.staffid    || null,
    supplier:    byKey.supplierid || null,
  };

  // Only the user tables that have a matching auditlog column are used.
  const sources = USER_SOURCES
    .map((s) => ({ ...s, auditColumn: c[s.type] }))
    .filter((s) => s.auditColumn);

  const fromSql = `
  FROM auditlog al
  ${sources
    .map((s) => `LEFT JOIN ${s.table} ${s.alias} ON ${s.alias}.${s.idColumn} = al.${s.auditColumn}`)
    .join('\n  ')}`;

  const actorNameSql = sources.length
    ? `COALESCE(${sources.map((s) => `CONCAT(${s.alias}.Name, ' ', ${s.alias}.Surname)`).join(', ')})`
    : 'NULL';

  const actorRoleSql = sources.length
    ? `CASE ${sources
        .map((s) => `WHEN al.${s.auditColumn} IS NOT NULL THEN '${ROLE_LABELS[s.type]}'`)
        .join(' ')} ELSE NULL END`
    : 'NULL';

  const actorIdSelect = USER_SOURCES
    .map((s) => (c[s.type] ? `al.${c[s.type]} AS ${s.type}_actor_id` : `NULL AS ${s.type}_actor_id`))
    .join(',\n              ');

  return {
    c,
    sources,
    fromSql,
    actorNameSql,
    actorRoleSql,
    actorIdSelect,
    descriptionSql: c.description ? `al.${c.description}` : 'NULL',
  };
};

const getContext = async () => {
  if (contextCache) return contextCache;

  const [rows] = await db.query('SHOW COLUMNS FROM auditlog');
  const byKey = {};
  rows.forEach((r) => {
    if (SAFE_NAME.test(r.Field)) byKey[normalize(r.Field)] = r.Field;
  });

  contextCache = buildContext(byKey);
  console.log('audit log columns resolved:', contextCache.c);
  return contextCache;
};

const prettyAction = (code) =>
  ACTION_LABELS[code] ||
  String(code || '')
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/^./, (ch) => ch.toUpperCase());

// Turns the stored description into something readable.
//   Store rows: "Store #4 (Name) | Approved | reason"
//   User rows:  "User owner-4 (Name) | Store Owner | Disabled"
const formatDetails = (action, description) => {
  const text = String(description || '').trim();
  if (!text) return '';
  const parts = text.split(' | ');

  if (String(action).startsWith('STORE_')) {
    const match = /^Store #(\d+) \((.*)\)$/.exec(parts[0]);
    const store = match ? `${match[2]} (store #${match[1]})` : parts[0];
    const reason = parts.slice(2).join(' | ').trim();
    return reason ? `${store}. Reason: ${reason}` : store;
  }

  if (action === 'USER_DISABLED' || action === 'USER_ENABLED') {
    const match = /^User \w+-\d+ \((.*)\)$/.exec(parts[0]);
    if (match) {
      const verb = action === 'USER_DISABLED' ? 'Disabled' : 'Enabled';
      const role = parts[1] ? ` (${parts[1]})` : '';
      return `${verb} ${match[1]}${role}`;
    }
  }

  return text;
};

const parseUserKey = (value) => {
  const match = /^(admin|owner|staff|supplier)-(\d+)$/.exec(String(value || ''));
  if (!match) return null;
  const id = Number(match[2]);
  return id > 0 ? { type: match[1], id } : null;
};

const buildWhere = (ctx, { search, action, userKey, days }) => {
  const { c } = ctx;
  const where = [];
  const params = [];

  if (days !== null) {
    where.push(`al.${c.createdAt} >= DATE_SUB(CURDATE(), INTERVAL ? DAY)`);
    params.push(days - 1);
  }

  if (action) {
    where.push(`al.${c.action} = ?`);
    params.push(action);
  }

  if (userKey) {
    const source = ctx.sources.find((s) => s.type === userKey.type);
    if (source) {
      where.push(`al.${source.auditColumn} = ?`);
      params.push(userKey.id);
    } else {
      // That kind of user cannot appear in this log, so nothing matches.
      where.push('1 = 0');
    }
  }

  if (search) {
    const like = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
    const lower = search.toLowerCase();
    const matchingCodes = Object.keys(ACTION_LABELS).filter((code) =>
      ACTION_LABELS[code].toLowerCase().includes(lower)
    );

    const pieces = [`al.${c.action} LIKE ?`];
    params.push(like);

    if (c.description) {
      pieces.unshift(`al.${c.description} LIKE ?`);
      params.unshift(like);
    }

    if (ctx.sources.length > 0) {
      pieces.push(`${ctx.actorNameSql} LIKE ?`);
      params.push(like);
    }

    if (matchingCodes.length > 0) {
      pieces.push(`al.${c.action} IN (?)`);
      params.push(matchingCodes);
    }

    where.push(`(${pieces.join(' OR ')})`);
  }

  return {
    whereSql: where.length ? `WHERE ${where.join(' AND ')}` : '',
    params,
  };
};

// Options for the Action and User dropdowns: only things that exist in the log.
const loadFilterOptions = async (ctx) => {
  const { c } = ctx;

  const [actionRows] = await db.query(
    `SELECT DISTINCT ${c.action} AS Action FROM auditlog WHERE ${c.action} IS NOT NULL`
  );
  const actions = actionRows
    .map((r) => ({ value: r.Action, label: prettyAction(r.Action) }))
    .sort((x, y) => x.label.localeCompare(y.label));

  const userResults = await Promise.all(
    ctx.sources.map((s) =>
      db.query(
        `SELECT x.${s.idColumn} AS id, CONCAT(x.Name, ' ', x.Surname) AS name
           FROM ${s.table} x
          WHERE x.${s.idColumn} IN (
                SELECT DISTINCT ${s.auditColumn} FROM auditlog
                 WHERE ${s.auditColumn} IS NOT NULL)`
      )
    )
  );

  const users = [];
  userResults.forEach(([rows], index) => {
    rows.forEach((r) =>
      users.push({ value: `${ctx.sources[index].type}-${r.id}`, label: r.name })
    );
  });
  users.sort((x, y) => x.label.localeCompare(y.label));

  return { actions, users };
};

// GET /api/admin/audit-log
//   ?search=&action=STORE_APPROVED&user=owner-4&range=7|30|90|all&page=1&limit=20
//   &export=true returns up to 5000 matching rows with no paging.
exports.listAuditLog = async (req, res) => {
  try {
    const errors = {};

    const range = String(req.query.range || '7');
    if (!Object.prototype.hasOwnProperty.call(RANGES, range)) {
      errors.range = 'Date range must be 7, 30, 90 or all.';
    }

    const action = req.query.action ? String(req.query.action).trim() : '';
    if (action && !/^[A-Z0-9_]{1,100}$/.test(action)) {
      errors.action = 'Invalid action.';
    }

    let userKey = null;
    if (req.query.user) {
      userKey = parseUserKey(req.query.user);
      if (!userKey) errors.user = 'Invalid user.';
    }

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({ message: 'Validation failed.', errors });
    }

    const search = String(req.query.search || '').trim().slice(0, 100);
    const isExport = String(req.query.export) === 'true';

    const requestedLimit = parseInt(req.query.limit, 10);
    const limit = isExport
      ? EXPORT_LIMIT
      : Math.min(Math.max(requestedLimit || DEFAULT_LIMIT, 1), MAX_LIMIT);
    const page = isExport ? 1 : Math.max(parseInt(req.query.page, 10) || 1, 1);
    const offset = (page - 1) * limit;

    const ctx = await getContext();
    const { c } = ctx;

    const { whereSql, params } = buildWhere(ctx, {
      search,
      action,
      userKey,
      days: RANGES[range],
    });

    const [[countRow]] = await db.query(
      `SELECT COUNT(*) AS total ${ctx.fromSql} ${whereSql}`,
      params
    );
    const [[allRow]] = await db.query('SELECT COUNT(*) AS total FROM auditlog');

    const [rows] = await db.query(
      `SELECT al.${c.id} AS AuditLogID,
              al.${c.action} AS Action,
              ${ctx.descriptionSql} AS Description,
              al.${c.createdAt} AS CreatedAt,
              ${ctx.actorIdSelect},
              ${ctx.actorRoleSql} AS actorRole,
              ${ctx.actorNameSql} AS actorName
         ${ctx.fromSql}
         ${whereSql}
        ORDER BY al.${c.createdAt} DESC, al.${c.id} DESC
        LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const events = rows.map((r) => {
      const actorId =
        r.admin_actor_id || r.owner_actor_id || r.staff_actor_id || r.supplier_actor_id;
      let user = r.actorName ? String(r.actorName).trim() : '';
      if (!user) user = r.actorRole ? `${r.actorRole} #${actorId}` : 'System';

      return {
        id:         r.AuditLogID,
        time:       r.CreatedAt,
        user,
        role:       r.actorRole || null,
        action:     prettyAction(r.Action),
        actionCode: r.Action,
        details:    formatDetails(r.Action, r.Description),
      };
    });

    const total = Number(countRow.total) || 0;

    return res.status(200).json({
      events,
      total,
      totalEntries: Number(allRow.total) || 0,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      filters: await loadFilterOptions(ctx),
    });
  } catch (err) {
    console.error('ADMIN AUDIT LOG ERROR:', err);
    return res.status(500).json({
      message: 'Server error.',
      debug: err && err.message,
      debugCode: err && err.code,
      debugSql: err && err.sql,
    });
  }
};