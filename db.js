/**
 * KTECH Home Appliances - Database Module
 * Uses Node.js native SQLite (DatabaseSync)
 * Location: data/ktech.db
 */

const { DatabaseSync } = require('node:sqlite');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

const BUNDLED_DATA_DIR = path.join(__dirname, 'data');
const BUNDLED_DB_PATH = path.join(BUNDLED_DATA_DIR, 'ktech.db');

function isDirWritable(dir) {
  try {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.accessSync(dir, fs.constants.W_OK);
    return true;
  } catch (_) {
    return false;
  }
}

const isLocalWritable = !process.env.VERCEL && isDirWritable(BUNDLED_DATA_DIR);
const DATA_DIR = isLocalWritable ? BUNDLED_DATA_DIR : '/tmp/ktech-data';
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'ktech.db');
if (!isLocalWritable && !fs.existsSync(DB_PATH) && fs.existsSync(BUNDLED_DB_PATH)) {
  fs.copyFileSync(BUNDLED_DB_PATH, DB_PATH);
}

const db = new DatabaseSync(DB_PATH);

// Pragmas for performance and data integrity
db.exec(`PRAGMA journal_mode = WAL;`);
db.exec(`PRAGMA foreign_keys = ON;`);

// Initialize Database Schema
db.exec(`
  -- Categories
  CREATE TABLE IF NOT EXISTS categories (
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
  );

  -- Subcategories
  CREATE TABLE IF NOT EXISTS subcategories (
    id TEXT PRIMARY KEY,
    category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    description TEXT,
    image TEXT,
    order_num INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  );

  -- Products
  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    sku TEXT,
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
  );

  -- Page-level SEO Configuration
  CREATE TABLE IF NOT EXISTS page_seo (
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
  );

  -- Retail Stores
  CREATE TABLE IF NOT EXISTS stores (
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
  );

  -- Blogs & Insights
  CREATE TABLE IF NOT EXISTS blogs (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    category TEXT NOT NULL,
    excerpt TEXT,
    content TEXT,
    image TEXT,
    author TEXT DEFAULT 'KTECH Editorial Team',
    read_time TEXT DEFAULT '4 min read',
    status TEXT DEFAULT 'published',
    published_at TEXT DEFAULT (datetime('now')),
    created_at TEXT DEFAULT (datetime('now'))
  );

  -- Enquiries
  CREATE TABLE IF NOT EXISTS enquiries (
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
    created_at TEXT DEFAULT (datetime('now'))
  );

  -- Quote Requests
  CREATE TABLE IF NOT EXISTS quotes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reference_id TEXT UNIQUE NOT NULL,
    customer_name TEXT NOT NULL,
    company_name TEXT,
    phone TEXT NOT NULL,
    email TEXT,
    customer_type TEXT DEFAULT 'Corporate',
    category_id TEXT,
    product_id TEXT,
    quantity TEXT,
    budget_range TEXT,
    delivery_location TEXT,
    required_date TEXT,
    customization_notes TEXT,
    status TEXT DEFAULT 'new',
    created_at TEXT DEFAULT (datetime('now'))
  );

  -- Site Settings & CMS Configuration
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT DEFAULT (datetime('now'))
  );

  -- Admin Users
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT DEFAULT 'admin',
    created_at TEXT DEFAULT (datetime('now'))
  );
`);

// Safe forward-compatible column migrations for existing databases
function ensureColumn(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name);
  if (!cols.includes(column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
  }
}

ensureColumn('categories', 'seo_title', 'TEXT');
ensureColumn('categories', 'seo_description', 'TEXT');
ensureColumn('categories', 'seo_keywords', 'TEXT');

ensureColumn('products', 'price', 'REAL DEFAULT 0');
ensureColumn('products', 'seo_keywords', 'TEXT');
ensureColumn('products', 'image_alt', 'TEXT');
ensureColumn('products', 'canonical_url', 'TEXT');
ensureColumn('products', 'og_title', 'TEXT');
ensureColumn('products', 'og_description', 'TEXT');
ensureColumn('products', 'robots_meta', "TEXT DEFAULT 'index, follow'");

// Populate unit prices for any existing products missing price
const DEFAULT_PRODUCT_PRICES = {
  'prod-01': 3890,
  'prod-02': 2490,
  'prod-03': 4690,
  'prod-04': 3290,
  'prod-05': 2750,
  'prod-06': 3450,
  'prod-07': 3190,
  'prod-08': 1850,
  'prod-09': 4150,
  'prod-10': 2890,
  'prod-11': 1690,
  'prod-12': 890,
  'prod-13': 790,
  'prod-14': 1290,
  'prod-15': 2190
};
try {
  const updPrice = db.prepare('UPDATE products SET price = ? WHERE id = ? AND (price IS NULL OR price <= 0)');
  Object.entries(DEFAULT_PRODUCT_PRICES).forEach(([pid, val]) => updPrice.run(val, pid));
  db.prepare('UPDATE products SET price = 1990 WHERE price IS NULL OR price <= 0').run();
} catch (_) {}

// Secure Password Hashing Helpers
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

// Ensure default Admin user exists (Login ID: Admin, Password: Admin)
function ensureDefaultAdminUser() {
  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get('Admin');
  if (!existing) {
    db.prepare(`
      INSERT INTO users (id, username, password_hash, role)
      VALUES (?, ?, ?, 'admin')
    `).run('admin-default', 'Admin', hashPassword('Admin'));
  }
}

ensureDefaultAdminUser();

db.hashPassword = hashPassword;
db.verifyPassword = verifyPassword;
db.ensureDefaultAdminUser = ensureDefaultAdminUser;

module.exports = db;
