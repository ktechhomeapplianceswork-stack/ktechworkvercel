/**
 * KTECH Home Appliances - Unified Dual Database Driver
 * Supports:
 *  1) Persistent Turso (libSQL over HTTPS Hrana v2 API) when TURSO_DATABASE_URL + TURSO_AUTH_TOKEN are set
 *  2) Local SQLite (Node.js built-in node:sqlite) fallback at data/ktech.db for local development
 */

const { DatabaseSync } = require('node:sqlite');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

const BUNDLED_DATA_DIR = path.join(__dirname, 'data');
const BUNDLED_DB_PATH = path.join(BUNDLED_DATA_DIR, 'ktech.db');

const TURSO_URL_RAW = (process.env.TURSO_DATABASE_URL || process.env.LIBSQL_URL || '').trim();
const TURSO_TOKEN = (process.env.TURSO_AUTH_TOKEN || process.env.LIBSQL_AUTH_TOKEN || '').trim();
const IS_TURSO = Boolean(TURSO_URL_RAW && TURSO_TOKEN);
const TURSO_PIPELINE_URL = IS_TURSO
  ? `${TURSO_URL_RAW.replace(/^libsql:\/\//i, 'https://').replace(/\/+$/, '')}/v2/pipeline`
  : '';

function isDirWritable(dir) {
  try {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.accessSync(dir, fs.constants.W_OK);
    return true;
  } catch (_) {
    return false;
  }
}

let localSqlite = null;
let DB_PATH = null;

function getLocalDb() {
  if (localSqlite) return localSqlite;
  const isLocalWritable = !process.env.VERCEL && isDirWritable(BUNDLED_DATA_DIR);
  const DATA_DIR = isLocalWritable ? BUNDLED_DATA_DIR : '/tmp/ktech-data';
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

  DB_PATH = path.join(DATA_DIR, 'ktech.db');
  if (!isLocalWritable && !fs.existsSync(DB_PATH) && fs.existsSync(BUNDLED_DB_PATH)) {
    fs.copyFileSync(BUNDLED_DB_PATH, DB_PATH);
  }
  localSqlite = new DatabaseSync(DB_PATH);
  localSqlite.exec('PRAGMA journal_mode = WAL;');
  localSqlite.exec('PRAGMA foreign_keys = ON;');
  return localSqlite;
}

// ==========================================
// TURSO HRANA HTTP v2 SERIALIZATION HELPERS
// ==========================================
function toHranaArg(v) {
  if (v === null || v === undefined) return { type: 'null' };
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return { type: 'null' };
    return Number.isInteger(v)
      ? { type: 'integer', value: String(v) }
      : { type: 'float', value: v };
  }
  if (typeof v === 'boolean') {
    return { type: 'integer', value: v ? '1' : '0' };
  }
  return { type: 'text', value: String(v) };
}

function decodeHranaCell(cell) {
  if (!cell || cell.type === 'null') return null;
  if (cell.type === 'integer') return Number(cell.value);
  if (cell.type === 'float') return Number(cell.value);
  return cell.value ?? null;
}

function decodeHranaRows(executeRes) {
  const result = executeRes?.result;
  if (!result) return { rows: [], affectedRowCount: 0, lastInsertRowid: null };
  const cols = (result.cols || []).map(c => c.name);
  const rows = (result.rows || []).map(row => {
    const obj = {};
    cols.forEach((colName, idx) => {
      obj[colName] = decodeHranaCell(row[idx]);
    });
    return obj;
  });
  return {
    rows,
    affectedRowCount: Number(result.affected_row_count || 0),
    lastInsertRowid: result.last_insert_rowid != null ? Number(result.last_insert_rowid) : null
  };
}

async function tursoPipeline(statements) {
  const requests = statements.map(s => ({
    type: 'execute',
    stmt: {
      sql: s.sql,
      args: (s.params || []).map(toHranaArg)
    }
  }));
  requests.push({ type: 'close' });

  const res = await fetch(TURSO_PIPELINE_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${TURSO_TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ requests })
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Turso HTTP ${res.status}: ${errText || res.statusText}`);
  }

  const data = await res.json();
  const out = [];
  for (let i = 0; i < statements.length; i++) {
    const entry = data.results && data.results[i];
    if (!entry) throw new Error('Missing Turso pipeline result');
    if (entry.type === 'error') {
      throw new Error(`Turso SQL error: ${entry.error?.message || 'Unknown error'}`);
    }
    out.push(decodeHranaRows(entry.response));
  }
  return out;
}

// ==========================================
// UNIFIED ASYNC QUERY API
// ==========================================
async function queryAll(sql, params = []) {
  await ensureSchema();
  if (IS_TURSO) {
    const [res] = await tursoPipeline([{ sql, params }]);
    return res.rows;
  }
  return getLocalDb().prepare(sql).all(...params);
}

async function queryOne(sql, params = []) {
  const rows = await queryAll(sql, params);
  return rows[0];
}

async function runSql(sql, params = []) {
  await ensureSchema();
  if (IS_TURSO) {
    const [res] = await tursoPipeline([{ sql, params }]);
    return { changes: res.affectedRowCount, lastInsertRowid: res.lastInsertRowid };
  }
  const info = getLocalDb().prepare(sql).run(...params);
  return {
    changes: Number(info.changes || 0),
    lastInsertRowid: info.lastInsertRowid != null ? Number(info.lastInsertRowid) : null
  };
}

async function execBatch(statements) {
  if (!statements || !statements.length) return [];
  if (IS_TURSO) {
    return tursoPipeline(statements);
  }
  const ldb = getLocalDb();
  return statements.map(s => {
    const p = s.params || [];
    if (s.expectRows) {
      return { rows: ldb.prepare(s.sql).all(...p) };
    }
    const info = ldb.prepare(s.sql).run(...p);
    return { changes: info.changes, lastInsertRowid: info.lastInsertRowid };
  });
}

// ==========================================
// SCHEMA INITIALIZATION & MIGRATIONS
// ==========================================
let schemaPromise = null;
let initialCategoriesCount = null;
const SCHEMA_VERSION = '2026-12-20-v6';

async function rawQueryAll(sql, params = []) {
  if (IS_TURSO) {
    const [res] = await tursoPipeline([{ sql, params }]);
    return res.rows;
  }
  return getLocalDb().prepare(sql).all(...params);
}

async function rawExecStatements(sqlList) {
  const stmts = sqlList.map(item => (typeof item === 'string' ? { sql: item, params: [] } : item));
  if (IS_TURSO) {
    return tursoPipeline(stmts);
  }
  const ldb = getLocalDb();
  return stmts.map(s => {
    const p = s.params || [];
    if (s.expectRows || /^\s*(SELECT|PRAGMA)\b/i.test(s.sql)) {
      return { rows: ldb.prepare(s.sql).all(...p) };
    }
    if (p.length) {
      const info = ldb.prepare(s.sql).run(...p);
      return { changes: info.changes, lastInsertRowid: info.lastInsertRowid };
    }
    ldb.exec(s.sql);
    return { changes: 0, lastInsertRowid: null };
  });
}

async function ensureColumn(table, column, definition) {
  const cols = await rawQueryAll(`PRAGMA table_info(${table})`);
  const names = cols.map(c => c.name);
  if (!names.includes(column)) {
    await rawExecStatements([`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`]);
  }
}

async function initSchemaInternal() {
  const ddlStatements = [
    `CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      description TEXT,
      image TEXT,
      featured INTEGER DEFAULT 1,
      order_num INTEGER DEFAULT 0,
      seo_title TEXT,
      seo_description TEXT,
      seo_keywords TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS subcategories (
      id TEXT PRIMARY KEY,
      category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      description TEXT,
      image TEXT,
      order_num INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      sku TEXT,
      brand TEXT,
      price REAL DEFAULT 0,
      category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
      subcategory_id TEXT,
      short_description TEXT,
      full_description TEXT,
      image TEXT NOT NULL,
      gallery TEXT,
      specifications TEXT,
      features TEXT,
      variants TEXT,
      featured INTEGER DEFAULT 1,
      status TEXT DEFAULT 'published',
      seo_title TEXT,
      seo_description TEXT,
      seo_keywords TEXT,
      image_alt TEXT,
      canonical_url TEXT,
      og_title TEXT,
      og_description TEXT,
      robots_meta TEXT DEFAULT 'index, follow',
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS page_seo (
      page_key TEXT PRIMARY KEY,
      page_name TEXT NOT NULL,
      path TEXT NOT NULL,
      seo_title TEXT,
      seo_description TEXT,
      seo_keywords TEXT,
      og_title TEXT,
      og_description TEXT,
      og_image TEXT,
      canonical_url TEXT,
      robots_meta TEXT DEFAULT 'index, follow',
      updated_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS stores (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      city TEXT NOT NULL,
      address TEXT NOT NULL,
      phone TEXT,
      email TEXT,
      timings TEXT,
      map_link TEXT,
      image TEXT,
      is_hub INTEGER DEFAULT 0,
      order_num INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS blogs (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      category TEXT NOT NULL,
      excerpt TEXT,
      content TEXT,
      image TEXT,
      banner_image TEXT,
      author TEXT DEFAULT 'KTECH Editorial Team',
      read_time TEXT DEFAULT '4 min read',
      featured INTEGER DEFAULT 0,
      faqs TEXT,
      seo_title TEXT,
      seo_description TEXT,
      status TEXT DEFAULT 'published',
      published_at TEXT DEFAULT (datetime('now')),
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS enquiries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reference_id TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT,
      city TEXT,
      enquiry_type TEXT DEFAULT 'Product Enquiry',
      category_id TEXT,
      product_id TEXT,
      subject TEXT,
      message TEXT NOT NULL,
      source_url TEXT,
      status TEXT DEFAULT 'new',
      admin_notes TEXT,
      updated_at TEXT DEFAULT (datetime('now')),
      created_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS quotes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reference_id TEXT UNIQUE NOT NULL,
      customer_name TEXT NOT NULL,
      company_name TEXT,
      phone TEXT NOT NULL,
      email TEXT,
      customer_type TEXT DEFAULT 'Corporate',
      category_id TEXT,
      product_id TEXT,
      product_items_json TEXT,
      quantity TEXT,
      budget_range TEXT,
      delivery_location TEXT,
      required_date TEXT,
      customization_notes TEXT,
      status TEXT DEFAULT 'new',
      admin_notes TEXT,
      updated_at TEXT DEFAULT (datetime('now')),
      created_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT DEFAULT 'admin',
      token_version INTEGER DEFAULT 1,
      must_change_password INTEGER DEFAULT 0,
      password_changed_at TEXT,
      failed_login_attempts INTEGER DEFAULT 0,
      locked_until TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS media_assets (
      web_path TEXT PRIMARY KEY,
      mime_type TEXT NOT NULL,
      data_base64 TEXT NOT NULL,
      size_bytes INTEGER DEFAULT 0,
      updated_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor TEXT,
      action TEXT NOT NULL,
      target TEXT,
      details TEXT,
      ip_address TEXT,
      user_agent TEXT,
      status TEXT DEFAULT 'ok',
      created_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS rate_limits (
      key TEXT PRIMARY KEY,
      count INTEGER NOT NULL DEFAULT 0,
      reset_at INTEGER NOT NULL
    )`
  ];

  const batchResults = await rawExecStatements([
    ...ddlStatements,
    { sql: "SELECT value FROM settings WHERE key = ?", params: ['schema_version'], expectRows: true },
    { sql: "SELECT id, password_hash FROM users WHERE username = ?", params: ['Admin'], expectRows: true },
    { sql: "SELECT COUNT(*) as count FROM categories", params: [], expectRows: true }
  ]);

  const schemaVerRow = batchResults[ddlStatements.length]?.rows?.[0];
  const adminRow = batchResults[ddlStatements.length + 1]?.rows?.[0];
  const catCountRow = batchResults[ddlStatements.length + 2]?.rows?.[0];
  initialCategoriesCount = Number(catCountRow?.count || 0);

  if (schemaVerRow?.value === SCHEMA_VERSION && adminRow) {
    return;
  }

  // Run forward-compatible column checks in a single batch only when schema_version is absent/outdated
  const pragmaResults = await rawExecStatements([
    'PRAGMA table_info(categories)',
    'PRAGMA table_info(products)',
    'PRAGMA table_info(enquiries)',
    'PRAGMA table_info(quotes)',
    'PRAGMA table_info(users)',
    'PRAGMA table_info(blogs)'
  ]);

  const colsOf = idx => new Set((pragmaResults[idx]?.rows || []).map(c => c.name));
  const catCols = colsOf(0);
  const prodCols = colsOf(1);
  const enqCols = colsOf(2);
  const quoteCols = colsOf(3);
  const userCols = colsOf(4);
  const blogCols = colsOf(5);

  const migrationStmts = [];
  const addMissingCol = (table, existingSet, col, def) => {
    if (!existingSet.has(col)) {
      migrationStmts.push(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
    }
  };

  addMissingCol('categories', catCols, 'seo_title', 'TEXT');
  addMissingCol('categories', catCols, 'seo_description', 'TEXT');
  addMissingCol('categories', catCols, 'seo_keywords', 'TEXT');

  addMissingCol('products', prodCols, 'brand', 'TEXT');
  addMissingCol('products', prodCols, 'price', 'REAL DEFAULT 0');
  addMissingCol('products', prodCols, 'seo_keywords', 'TEXT');
  addMissingCol('products', prodCols, 'image_alt', 'TEXT');
  addMissingCol('products', prodCols, 'canonical_url', 'TEXT');
  addMissingCol('products', prodCols, 'og_title', 'TEXT');
  addMissingCol('products', prodCols, 'og_description', 'TEXT');
  addMissingCol('products', prodCols, 'robots_meta', "TEXT DEFAULT 'index, follow'");

  addMissingCol('enquiries', enqCols, 'admin_notes', 'TEXT');
  addMissingCol('enquiries', enqCols, 'updated_at', 'TEXT');
  addMissingCol('enquiries', enqCols, 'consent_accepted', 'INTEGER DEFAULT 0');
  addMissingCol('enquiries', enqCols, 'consent_timestamp', 'TEXT');
  addMissingCol('enquiries', enqCols, 'privacy_version', 'TEXT');

  addMissingCol('quotes', quoteCols, 'product_items_json', 'TEXT');
  addMissingCol('quotes', quoteCols, 'admin_notes', 'TEXT');
  addMissingCol('quotes', quoteCols, 'updated_at', 'TEXT');
  addMissingCol('quotes', quoteCols, 'consent_accepted', 'INTEGER DEFAULT 0');
  addMissingCol('quotes', quoteCols, 'consent_timestamp', 'TEXT');
  addMissingCol('quotes', quoteCols, 'privacy_version', 'TEXT');

  addMissingCol('users', userCols, 'token_version', 'INTEGER DEFAULT 1');
  addMissingCol('users', userCols, 'must_change_password', 'INTEGER DEFAULT 0');
  addMissingCol('users', userCols, 'password_changed_at', 'TEXT');
  addMissingCol('users', userCols, 'failed_login_attempts', 'INTEGER DEFAULT 0');
  addMissingCol('users', userCols, 'locked_until', 'TEXT');

  addMissingCol('blogs', blogCols, 'banner_image', 'TEXT');
  addMissingCol('blogs', blogCols, 'featured', 'INTEGER DEFAULT 0');
  addMissingCol('blogs', blogCols, 'faqs', 'TEXT');
  addMissingCol('blogs', blogCols, 'seo_title', 'TEXT');
  addMissingCol('blogs', blogCols, 'seo_description', 'TEXT');
  addMissingCol('blogs', blogCols, 'updated_at', 'TEXT');

  // Normalize legacy blog categories & ensure banner_image defaults safely
  migrationStmts.push(`UPDATE blogs SET category = 'Corporate Gifting', featured = 1 WHERE UPPER(category) = 'GIFTING IDEAS'`);
  migrationStmts.push(`UPDATE blogs SET category = 'Guides & Tips', featured = 1 WHERE UPPER(category) = 'BUYING GUIDE'`);
  migrationStmts.push(`UPDATE blogs SET category = 'Kitchen & Appliances', featured = 1 WHERE UPPER(category) = 'PRODUCT GUIDE'`);
  migrationStmts.push(`UPDATE blogs SET banner_image = image WHERE (banner_image IS NULL OR banner_image = '') AND image IS NOT NULL`);

  // Enforce strict official 10-category display order across DB & API
  const orderedCategoryIds = [
    'cookware',
    'triply-cookware',
    'gas-stoves',
    'electrical-appliances',
    'dinner-sets',
    'drinkware',
    'insulated-hot-boxes',
    'insulated-lunch-boxes',
    'storage-containers',
    'stainless-steel-combo-sets'
  ];
  orderedCategoryIds.forEach((catId, idx) => {
    migrationStmts.push({
      sql: `UPDATE categories SET order_num = ?, updated_at = datetime('now') WHERE id = ?`,
      params: [idx + 1, catId]
    });
  });

  migrationStmts.push({
    sql: `UPDATE page_seo SET seo_description = ? WHERE page_key = 'categories'`,
    params: ['Browse KTECH 10 official categories: Cookware, Tri-Ply Cookware, LPG Gas Stoves, Electrical Appliances, Dinner Sets, Drinkware, Insulated Hot Boxes, Insulated Lunch Boxes, Storage Containers & Stainless Steel Combo Sets.']
  });

  // Seed baseline articles across all 6 ordered categories if absent (never overwriting user edits)
  const initialExpandedBlogs = [
    {
      id: 'blog-04',
      title: 'Thoughtful Wedding Return Gift Ideas Guests Will Use Every Day',
      slug: 'thoughtful-wedding-return-gift-ideas-guests-use-every-day',
      category: 'Wedding Gifts',
      excerpt: 'Explore durable mirror-polish stainless steel dinnerware, hotpot casseroles, and boxed kitchen combos guests genuinely cherish.',
      content: `<p>Modern families increasingly prefer high-utility stainless steel cookware, casserole sets, and mirror-finish thali packs over disposable wedding return favors.</p><h2>Why Kitchen Return Gifts Outlast Traditional Favors</h2><p>Durable SS 304 serving bowls, insulated hot boxes, and royal dinner sets become part of daily family meals for decades.</p><h3>Popular Budget Tiers for Reception &amp; Muhurtham</h3><ul><li><strong>Under ₹1,000:</strong> Compact stainless steel lunch carriers and thermal flasks.</li><li><strong>₹1,500 – ₹3,000:</strong> Insulated casserole hotpot sets and 5-piece combo presentation boxes.</li><li><strong>Executive Trousseau (₹3,000+):</strong> 32-piece royal stainless steel dinner sets.</li></ul><h2>Bulk Ordering &amp; Custom Wedding Sleeves</h2><p>KTECH provides festive protective sleeves, personalized event greeting cards, and batch delivery ahead of your ceremony.</p>`,
      image: '/Images/Home/solution-combo-gift-set.jpg',
      banner_image: '/Images/Dinner Sets/KTECH 32-Piece Stainless Steel Royal Family Dinner Set/KTECH_32_Piece_Stainless_Steel_Royal_Family_Dinner_Set.jpg',
      author: 'KTECH Editorial Team',
      read_time: '5 min read',
      featured: 1,
      faqs: JSON.stringify([
        { q: 'What is the minimum order quantity for wedding return gifts?', a: 'MOQs start at 25 units or 15 boxed combo sets with tiered bulk pricing.' },
        { q: 'Can KTECH include custom wedding greeting inserts?', a: 'Yes, custom printed ribbon cards and gift box sleeves are available on 50+ pack orders.' }
      ])
    },
    {
      id: 'blog-05',
      title: 'Practical Festive Gifts for Diwali, Pongal & Corporate Celebrations',
      slug: 'practical-festive-gifts-for-diwali-pongal-and-celebrations',
      category: 'Festive Gifting',
      excerpt: 'Discover high-utility pressure cookers, induction cooktops, and combo kitchen gift packs designed to delight employees and families.',
      content: `<p>Festive bonuses and client hampers create lasting goodwill when they bring warmth and practicality directly into employees' kitchens.</p><h2>Top Festive Gifting Picks for 2026</h2><p>From sleek 750W copper-motor mixer grinders to compact induction + kettle combos, everyday appliances deliver unbeatable utility.</p><table><thead><tr><th>Gift Category</th><th>Ideal Occasion</th><th>Recommended Budget</th></tr></thead><tbody><tr><td>Vacuum Thermal Flasks</td><td>Team &amp; Field Staff Rewards</td><td>₹750 – ₹1,000</td></tr><tr><td>Insulated Hot Boxes</td><td>Diwali &amp; Pongal Family Sets</td><td>₹1,200 – ₹1,800</td></tr><tr><td>Executive Combo Boxes</td><td>Management &amp; Dealer Partners</td><td>₹2,200 – ₹4,200</td></tr></tbody></table><h2>Peak Season Planning Timeline</h2><p>Reserve stock 3–5 weeks ahead of Diwali or Pongal for custom laser branding and pan-India courier scheduling.</p>`,
      image: '/Images/Home/solution-festival-gifting.jpg',
      banner_image: '/Images/Festival Gift Packs/KTECH Festive Celebration Kitchen Gift Set with Mixer & Pan/KTECH_Festive_Celebration_Kitchen_Gift_Set_with_Mixer_Pan.jpg',
      author: 'KTECH Corporate Gifting Division',
      read_time: '5 min read',
      featured: 0,
      faqs: JSON.stringify([
        { q: 'Do you support direct courier delivery to employee homes?', a: 'Yes, KTECH supports both centralized office pallets and multi-address doorstep fulfillment across India.' }
      ])
    },
    {
      id: 'blog-06',
      title: 'Choosing the Right Factory-Direct Wholesale Kitchen Partner',
      slug: 'choosing-the-right-factory-direct-wholesale-kitchen-partner',
      category: 'Bulk & Wholesale',
      excerpt: 'What retail buyers, supermarket chains, and institutional procurement heads should evaluate before locking in bulk cookware contracts.',
      content: `<p>Reliable wholesale supply hinges on metallurgical consistency, GST documentation accuracy, protective master carton packaging, and responsive replenishment lead times.</p><h2>Why Factory-Direct Beats Multi-Tier Distributors</h2><p>Direct sourcing from our Coimbatore manufacturing and dispatch hub preserves up to 28% retail margin while guaranteeing genuine replacement warranties.</p><h3>Procurement Checklist for Retail &amp; B2B Buyers</h3><ul><li><strong>HSN &amp; GST ITC Compliance:</strong> Verified B2B tax invoices for clean input credit claims.</li><li><strong>Consistent Build Gauge:</strong> Uniform Tri-Ply wall thickness and SS 304 food-grade compliance.</li><li><strong>Volume Flexibility:</strong> Pilot orders starting at 25 units scaling seamlessly to full-truckload stock.</li></ul>`,
      image: '/Images/Home/solution-wholesale-cookware.jpg',
      banner_image: '/Images/Home/bulk-corporate-gifting.jpg',
      author: 'KTECH B2B Commercial Desk',
      read_time: '4 min read',
      featured: 0,
      faqs: JSON.stringify([
        { q: 'Are GST tax invoices with HSN codes provided on every wholesale lot?', a: 'Yes, full GSTIN-compliant invoices are issued for every order so commercial buyers claim 100% ITC.' }
      ])
    }
  ];

  for (const b of initialExpandedBlogs) {
    migrationStmts.push({
      sql: `
        INSERT INTO blogs (id, title, slug, category, excerpt, content, image, banner_image, author, read_time, featured, faqs, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published')
        ON CONFLICT(id) DO NOTHING
      `,
      params: [b.id, b.title, b.slug, b.category, b.excerpt, b.content, b.image, b.banner_image, b.author, b.read_time, b.featured, b.faqs]
    });
  }

  const envBootstrapPass = (process.env.KTECH_ADMIN_PASSWORD || '').trim();
  if (!adminRow) {
    const initialPass = envBootstrapPass || 'Admin';
    const mustChange = envBootstrapPass ? 0 : 1;
    migrationStmts.push({
      sql: `INSERT INTO users (id, username, password_hash, role, token_version, must_change_password) VALUES (?, ?, ?, 'admin', 1, ?)`,
      params: ['admin-default', 'Admin', hashPassword(initialPass), mustChange]
    });
  } else if (verifyPassword('Admin', adminRow.password_hash)) {
    migrationStmts.push({
      sql: `UPDATE users SET must_change_password = 1 WHERE id = ?`,
      params: [adminRow.id]
    });
  }

  migrationStmts.push({
    sql: `INSERT INTO settings (key, value, updated_at) VALUES ('schema_version', ?, datetime('now'))
          ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
    params: [SCHEMA_VERSION]
  });

  if (migrationStmts.length) {
    await rawExecStatements(migrationStmts);
  }
}

async function ensureSchema() {
  if (!schemaPromise) {
    schemaPromise = initSchemaInternal().catch(err => {
      schemaPromise = null;
      throw err;
    });
  }
  return schemaPromise;
}

// ==========================================
// PASSWORD HASHING & CHECKPOINT HELPERS
// ==========================================
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(String(password), salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

async function ensureDefaultAdminUser() {
  await ensureSchema();
}

function checkpoint() {
  if (!IS_TURSO && localSqlite) {
    try { localSqlite.exec('PRAGMA wal_checkpoint(TRUNCATE);'); } catch (_) {}
  }
}

module.exports = {
  isTurso: IS_TURSO,
  mode: IS_TURSO ? 'turso' : 'sqlite',
  ensureSchema,
  getInitialCategoriesCount: () => initialCategoriesCount,
  ensureDefaultAdminUser,
  queryAll,
  queryOne,
  run: runSql,
  execBatch,
  hashPassword,
  verifyPassword,
  checkpoint
};
