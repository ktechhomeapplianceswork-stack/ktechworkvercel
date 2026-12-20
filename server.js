/**
 * KTECH Home Appliances - Web Server, Admin Portal API & Dynamic SEO Engine
 * Full-stack Node.js server backed by Dual DB (Turso Cloud HTTP v2 + Local SQLite)
 */

const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const url = require('url');
const db = require('./db');
const seedDatabase = require('./seed');
const {
  saveProductUploadedImage,
  saveCategoryUploadedImage,
  saveBlogUploadedImage,
  syncProductImages,
  deleteProductImages,
  resolveWebToDisk,
  detectImageFormat
} = require('./image-helper');

const PORT = parseInt(process.env.PORT, 10) || 3000;
const BASE_DIR = __dirname;
const AVOID_STATIC_DIR = process.env.VERCEL ? BASE_DIR : null;
const WRITABLE_IMG_BASE = (() => {
  try {
    if (!process.env.VERCEL) {
      fs.accessSync(BASE_DIR, fs.constants.W_OK);
      return BASE_DIR;
    }
  } catch (_) { }
  const tmpBase = '/tmp/ktech-storage';
  if (!fs.existsSync(tmpBase)) fs.mkdirSync(tmpBase, { recursive: true });
  return tmpBase;
})();

const isManagedProductImg = webP =>
  Boolean(
    webP &&
    typeof webP === 'string' &&
    webP.startsWith('/Images/') &&
    !webP.startsWith('/Images/Home/') &&
    !webP.startsWith('/Images/categories/')
  );

async function persistMediaAsset(webPath, buffer, mimeType) {
  if (!webPath || !Buffer.isBuffer(buffer) || buffer.length === 0) return;
  const cleanWeb = '/' + String(webPath).replace(/^\/+/, '');
  const detected = detectImageFormat(buffer);
  const mime = mimeType || detected?.mime || 'image/jpeg';
  await db.run(
    `INSERT INTO media_assets (web_path, mime_type, data_base64, size_bytes, updated_at)
     VALUES (?, ?, ?, ?, datetime('now'))
     ON CONFLICT(web_path) DO UPDATE SET
       mime_type = excluded.mime_type,
       data_base64 = excluded.data_base64,
       size_bytes = excluded.size_bytes,
       updated_at = datetime('now')`,
    [cleanWeb, mime, buffer.toString('base64'), buffer.length]
  );
}

async function hydrateMediaToDisk(webPaths) {
  const uniquePaths = Array.from(new Set((webPaths || []).filter(p => typeof p === 'string' && p.startsWith('/Images/'))));
  for (const rel of uniquePaths) {
    const tDisk = resolveWebToDisk(WRITABLE_IMG_BASE, rel);
    if (!tDisk || fs.existsSync(tDisk)) continue;
    const bDisk = resolveWebToDisk(BASE_DIR, rel);
    if (WRITABLE_IMG_BASE !== BASE_DIR && bDisk && fs.existsSync(bDisk)) {
      fs.mkdirSync(path.dirname(tDisk), { recursive: true });
      fs.copyFileSync(bDisk, tDisk);
      continue;
    }
    const row = await db.queryOne('SELECT data_base64 FROM media_assets WHERE web_path = ?', [rel]);
    if (row && row.data_base64) {
      fs.mkdirSync(path.dirname(tDisk), { recursive: true });
      fs.writeFileSync(tDisk, Buffer.from(row.data_base64, 'base64'));
    }
  }
}

async function syncMovedMediaAssets(movedAssets) {
  if (!Array.isArray(movedAssets) || !movedAssets.length) return;
  for (const mv of movedAssets) {
    if (!mv || !mv.from || !mv.to || mv.from === mv.to) continue;
    const newDisk = resolveWebToDisk(WRITABLE_IMG_BASE, mv.to);
    if (newDisk && fs.existsSync(newDisk)) {
      const buf = fs.readFileSync(newDisk);
      await persistMediaAsset(mv.to, buf);
    } else {
      const oldRow = await db.queryOne('SELECT mime_type, data_base64, size_bytes FROM media_assets WHERE web_path = ?', [mv.from]);
      if (oldRow && oldRow.data_base64) {
        await db.run(
          `INSERT INTO media_assets (web_path, mime_type, data_base64, size_bytes, updated_at)
           VALUES (?, ?, ?, ?, datetime('now'))
           ON CONFLICT(web_path) DO UPDATE SET
             mime_type = excluded.mime_type,
             data_base64 = excluded.data_base64,
             size_bytes = excluded.size_bytes,
             updated_at = datetime('now')`,
          [mv.to, oldRow.mime_type, oldRow.data_base64, oldRow.size_bytes || 0]
        );
      }
    }
    if (isManagedProductImg(mv.from)) {
      try { await db.run('DELETE FROM media_assets WHERE web_path = ?', [mv.from]); } catch (_) { }
    }
  }
}

async function removeMediaAssets(webPaths) {
  const unique = Array.from(new Set((webPaths || []).filter(isManagedProductImg)));
  for (const p of unique) {
    try { await db.run('DELETE FROM media_assets WHERE web_path = ?', [p]); } catch (_) { }
  }
}
const AUTH_SECRET = (() => {
  const envSecret = (process.env.KTECH_AUTH_SECRET || '').trim();
  if (envSecret) return envSecret;
  if (process.env.VERCEL || process.env.NODE_ENV === 'production') {
    throw new Error('SECURITY FATAL: KTECH_AUTH_SECRET environment variable must be configured in production.');
  }
  const secretFile = path.join(BASE_DIR, '.ktech-local-secret');
  try {
    if (fs.existsSync(secretFile)) {
      const existing = fs.readFileSync(secretFile, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretFile, generated, { mode: 0o600 });
    return generated;
  } catch (_) {
    return crypto.randomBytes(32).toString('hex');
  }
})();

const CSP_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'"
].join('; ');

// Lazy once-per-process database schema & empty-DB seeding
let initPromise = null;
async function ensureReady() {
  if (!initPromise) {
    initPromise = (async () => {
      await db.ensureSchema();
      const initCount = typeof db.getInitialCategoriesCount === 'function' ? db.getInitialCategoriesCount() : null;
      if (initCount === null) {
        const catRow = await db.queryOne('SELECT COUNT(*) as count FROM categories');
        if (!catRow || Number(catRow.count) === 0) {
          await seedDatabase();
        }
      } else if (initCount === 0) {
        await seedDatabase();
      }
    })().catch(err => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf'
};

// ==========================================
// UTILITY HELPERS
// ==========================================
function parseRequestBody(req, maxBytes = 25 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', chunk => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Request entity too large (max 25MB)'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const body = Buffer.concat(chunks).toString('utf8');
      if (!body) return resolve({});
      const contentType = req.headers['content-type'] || '';
      if (contentType.includes('application/json')) {
        try {
          resolve(JSON.parse(body));
        } catch (_) {
          reject(new Error('Invalid JSON format'));
        }
      } else if (contentType.includes('application/x-www-form-urlencoded')) {
        const params = new URLSearchParams(body);
        const obj = {};
        for (const [key, val] of params.entries()) obj[key] = val;
        resolve(obj);
      } else {
        try {
          resolve(JSON.parse(body));
        } catch (_) {
          resolve({ raw: body });
        }
      }
    });
    req.on('error', reject);
  });
}

function getClientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (xff && typeof xff === 'string') {
    return xff.split(',')[0].trim().slice(0, 64);
  }
  return String(req.socket?.remoteAddress || 'unknown').slice(0, 64);
}

function isHttpsRequest(req) {
  const xfProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return xfProto === 'https' || Boolean(process.env.VERCEL);
}

function isAllowedOrigin(req, originStr) {
  if (!originStr || typeof originStr !== 'string') return false;
  try {
    const parsed = new URL(originStr);
    const host = String(req.headers.host || '').toLowerCase();
    const originHost = parsed.host.toLowerCase();
    if (host && originHost === host) return true;
    if (originHost === 'ktechworkvercel.vercel.app') return true;
    if (!process.env.VERCEL && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')) {
      return true;
    }
  } catch (_) {
    return false;
  }
  return false;
}

function setSecurityHeaders(req, res) {
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader('Content-Security-Policy', CSP_POLICY);
  if (isHttpsRequest(req)) {
    res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  }
}

function setCorsHeaders(req, res) {
  const origin = req.headers.origin;
  if (origin && isAllowedOrigin(req, origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  }
}

function enforceSameOriginAndJson(req, res) {
  const origin = req.headers.origin;
  const referer = req.headers.referer;
  if (origin && !isAllowedOrigin(req, origin)) {
    sendJson(res, 403, { success: false, error: 'Cross-origin request blocked by security policy.' });
    return false;
  }
  if (!origin && referer && !isAllowedOrigin(req, referer)) {
    sendJson(res, 403, { success: false, error: 'Cross-site referer blocked by security policy.' });
    return false;
  }
  if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
    const contentLen = Number(req.headers['content-length'] || 0);
    const ct = String(req.headers['content-type'] || '').toLowerCase();
    if (contentLen > 0 && !ct.includes('application/json')) {
      sendJson(res, 415, { success: false, error: 'Content-Type must be application/json.' });
      return false;
    }
  }
  return true;
}

async function checkRateLimit(key, maxRequests, windowMs) {
  const now = Date.now();
  const resetAt = now + windowMs;
  try {
    const row = await db.queryOne('SELECT count, reset_at FROM rate_limits WHERE key = ?', [key]);
    if (!row || Number(row.reset_at) <= now) {
      await db.run(
        `INSERT INTO rate_limits (key, count, reset_at) VALUES (?, 1, ?)
         ON CONFLICT(key) DO UPDATE SET count = 1, reset_at = excluded.reset_at`,
        [key, resetAt]
      );
      return { allowed: true, remaining: maxRequests - 1, retryAfterSec: Math.ceil(windowMs / 1000) };
    }
    const nextCount = Number(row.count || 0) + 1;
    if (nextCount > maxRequests) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSec: Math.max(1, Math.ceil((Number(row.reset_at) - now) / 1000))
      };
    }
    await db.run('UPDATE rate_limits SET count = ? WHERE key = ?', [nextCount, key]);
    return { allowed: true, remaining: Math.max(0, maxRequests - nextCount), retryAfterSec: 0 };
  } catch (err) {
    console.warn('Rate limit check warning:', err.message);
    return { allowed: true, remaining: 1, retryAfterSec: 0 };
  }
}

async function recordAuditLog({ actor = 'anonymous', action, target = '', details = '', req = null, status = 'ok' }) {
  try {
    const ip = req ? getClientIp(req) : '';
    const ua = req ? String(req.headers['user-agent'] || '').slice(0, 180) : '';
    await db.run(
      `INSERT INTO audit_logs (actor, action, target, details, ip_address, user_agent, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        String(actor || 'system').slice(0, 80),
        String(action || 'unknown').slice(0, 80),
        String(target || '').slice(0, 140),
        String(details || '').slice(0, 400),
        ip,
        ua,
        String(status || 'ok').slice(0, 24)
      ]
    );
  } catch (err) {
    console.warn('Audit log write warning:', err.message);
  }
}

function buildAdminCookie(req, tokenValue, maxAgeSec = 86400) {
  const securePart = isHttpsRequest(req) ? '; Secure' : '';
  return `ktech_admin_session=${encodeURIComponent(tokenValue)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAgeSec}${securePart}`;
}

function sendJson(res, statusCode, data, extraHeaders = {}) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8', ...extraHeaders });
  res.end(JSON.stringify(data));
}

function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'ktech-product';
}

const BLOG_CATEGORIES = [
  {
    name: 'Corporate Gifting',
    slug: 'corporate-gifting',
    description: 'Discover thoughtful corporate gifting ideas, practical kitchen essentials, and guidance for selecting gifts for employees, clients, and business partners.',
    image: '/Images/Home/blog-corporate-gifting.jpg',
    relatedCategoryIds: ['stainless-steel-combo-sets', 'drinkware', 'insulated-lunch-boxes', 'insulated-hot-boxes']
  },
  {
    name: 'Wedding Gifts',
    slug: 'wedding-gifts',
    description: 'Explore enduring stainless steel dinner sets, casserole hotpots, and boxed return gift sets cherished by families.',
    image: '/Images/Home/solution-combo-gift-set.jpg',
    relatedCategoryIds: ['dinner-sets', 'stainless-steel-combo-sets', 'insulated-hot-boxes', 'cookware']
  },
  {
    name: 'Festive Gifting',
    slug: 'festive-gifting',
    description: 'Celebrate Diwali, Pongal, and milestone occasions with high-utility cookware sets and small kitchen appliance hampers.',
    image: '/Images/Home/solution-festival-gifting.jpg',
    relatedCategoryIds: ['stainless-steel-combo-sets', 'electrical-appliances', 'cookware', 'triply-cookware']
  },
  {
    name: 'Bulk & Wholesale',
    slug: 'bulk-wholesale',
    description: 'Factory-direct wholesale supply insights, MOQ planning, custom branding options, and GST compliance for retail & institutional buyers.',
    image: '/Images/Home/solution-wholesale-cookware.jpg',
    relatedCategoryIds: ['cookware', 'triply-cookware', 'gas-stoves', 'electrical-appliances']
  },
  {
    name: 'Kitchen & Appliances',
    slug: 'kitchen-appliances',
    description: 'Compare Tri-Ply cookware, forged brass LPG stoves, and pure copper-motor kitchen appliances for daily Indian cooking.',
    image: '/Images/Home/blog-lpg-gas-stove.jpg',
    relatedCategoryIds: ['electrical-appliances', 'gas-stoves', 'triply-cookware', 'cookware']
  },
  {
    name: 'Guides & Tips',
    slug: 'guides-tips',
    description: 'Practical buying checklists, cookware sizing guides, and easy care instructions for lasting appliance performance.',
    image: '/Images/Home/blog-pressure-cooker.jpg',
    relatedCategoryIds: ['triply-cookware', 'cookware', 'storage-containers', 'insulated-hot-boxes']
  }
];

function findBlogCategoryMeta(nameOrSlug) {
  const q = String(nameOrSlug || '').trim().toLowerCase();
  if (!q) return null;
  return BLOG_CATEGORIES.find(c => c.slug === q || c.name.toLowerCase() === q) || null;
}

async function makeUniqueBlogSlug(baseSlug, excludeId = null) {
  let candidate = slugify(baseSlug || 'ktech-guide');
  let counter = 2;
  while (true) {
    const existing = excludeId
      ? await db.queryOne('SELECT id FROM blogs WHERE slug = ? AND id != ?', [candidate, excludeId])
      : await db.queryOne('SELECT id FROM blogs WHERE slug = ?', [candidate]);
    if (!existing) return candidate;
    candidate = `${slugify(baseSlug || 'ktech-guide')}-${counter}`;
    counter++;
  }
}

async function makeUniqueSlug(baseSlug, excludeProductId = null) {
  let candidate = slugify(baseSlug);
  let counter = 2;
  while (true) {
    const existing = excludeProductId
      ? await db.queryOne('SELECT id FROM products WHERE slug = ? AND id != ?', [candidate, excludeProductId])
      : await db.queryOne('SELECT id FROM products WHERE slug = ?', [candidate]);
    if (!existing) return candidate;
    candidate = `${slugify(baseSlug)}-${counter}`;
    counter++;
  }
}

function parseJsonSafe(str, fallback) {
  if (!str) return fallback;
  if (typeof str !== 'string') return str;
  try {
    return JSON.parse(str);
  } catch (_) {
    return fallback;
  }
}

function stripPublicSkuFields(row) {
  if (!row || typeof row !== 'object') return row;
  const copy = { ...row };
  delete copy.sku;
  delete copy.subcategory_id;
  delete copy.subcategory_name;
  delete copy.subcategory_slug;
  return copy;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function encodeWebPath(p) {
  if (!p) return '/Images/categories/Cookware.png';
  if (p.startsWith('http://') || p.startsWith('https://') || p.startsWith('data:')) return p;
  const clean = p.startsWith('/') ? p : '/' + p;
  return clean
    .split('/')
    .map((seg, idx) => (idx === 0 || !seg ? seg : encodeURIComponent(decodeURIComponent(seg))))
    .join('/');
}

// ==========================================
// LEAD NOTIFICATION DISPATCHER (Resend + Optional Webhook)
// ==========================================
async function sendLeadNotification({ subject, html, replyTo, payload }) {
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  const webhookUrl = (process.env.ENQUIRY_WEBHOOK_URL || '').trim();
  const notifyTo = (process.env.NOTIFY_TO_EMAIL || 'sales@ktechappliances.com').trim();
  const notifyFrom = (process.env.NOTIFY_FROM_EMAIL || 'KTECH Desk <onboarding@resend.dev>').trim();

  let emailSent = false;
  let webhookSent = false;

  if (resendKey) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5000);
      const emailPayload = {
        from: notifyFrom,
        to: [notifyTo],
        subject,
        html
      };
      if (replyTo && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(replyTo)) {
        emailPayload.reply_to = replyTo;
      }
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(emailPayload),
        signal: ctrl.signal
      });
      clearTimeout(timer);
      emailSent = r.ok;
      if (!r.ok) {
        const txt = await r.text().catch(() => '');
        console.warn('Resend notify non-OK:', r.status, txt);
      }
    } catch (err) {
      console.warn('Resend notify warning:', err.message);
    }
  }

  if (webhookUrl) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 4000);
      const wr = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload || { subject }),
        signal: ctrl.signal
      });
      clearTimeout(timer);
      webhookSent = wr.ok;
    } catch (err) {
      console.warn('Webhook notify warning:', err.message);
    }
  }

  return { emailSent, webhookSent };
}

// ==========================================
// ADMIN SESSION AUTHENTICATION
// ==========================================
function parseCookies(req) {
  const cookieHeader = req.headers.cookie || '';
  const cookies = {};
  cookieHeader.split(';').forEach(pair => {
    const idx = pair.indexOf('=');
    if (idx > 0) {
      const k = pair.slice(0, idx).trim();
      const v = pair.slice(idx + 1).trim();
      cookies[k] = decodeURIComponent(v);
    }
  });
  return cookies;
}

function createSessionToken(user) {
  const payload = {
    id: user.id,
    username: user.username,
    role: user.role || 'admin',
    tv: Number(user.token_version || 1),
    exp: Date.now() + 24 * 60 * 60 * 1000
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', AUTH_SECRET).update(payloadB64).digest('hex');
  return `${payloadB64}.${sig}`;
}

function verifySessionToken(token) {
  if (!token || !token.includes('.')) return null;
  const [payloadB64, sigHex] = token.split('.');
  const expectedSig = crypto.createHmac('sha256', AUTH_SECRET).update(payloadB64).digest('hex');
  try {
    const a = Buffer.from(sigHex, 'hex');
    const b = Buffer.from(expectedSig, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!payload || !payload.exp || payload.exp < Date.now()) return null;
    return payload;
  } catch (_) {
    return null;
  }
}

async function getAuthenticatedAdmin(req) {
  const cookies = parseCookies(req);
  let payload = null;
  if (cookies.ktech_admin_session) {
    payload = verifySessionToken(cookies.ktech_admin_session);
  }
  if (!payload) {
    const auth = req.headers.authorization || '';
    if (auth.startsWith('Bearer ')) {
      payload = verifySessionToken(auth.slice(7).trim());
    }
  }
  if (!payload || !payload.id) return null;
  try {
    const user = await db.queryOne(
      'SELECT id, username, role, token_version, must_change_password FROM users WHERE id = ?',
      [payload.id]
    );
    if (!user) return null;
    if (Number(payload.tv || 1) !== Number(user.token_version || 1)) return null;
    return {
      id: user.id,
      username: user.username,
      role: user.role || 'admin',
      tokenVersion: Number(user.token_version || 1),
      mustChangePassword: Boolean(user.must_change_password)
    };
  } catch (_) {
    return null;
  }
}

async function requireAdmin(req, res) {
  const admin = await getAuthenticatedAdmin(req);
  if (!admin) {
    sendJson(res, 401, { success: false, error: 'Admin authentication required. Please log in.' });
    return null;
  }
  return admin;
}

// ==========================================
// DYNAMIC ROUTE & SEO ENGINE
// ==========================================
const ROUTE_TO_PAGE_KEY = {
  '/': 'home',
  '/home': 'home',
  '/index.html': 'home',
  '/categories': 'categories',
  '/categories.html': 'categories',
  '/products': 'products',
  '/products.html': 'products',
  '/about': 'about',
  '/about-us': 'about',
  '/about.html': 'about',
  '/bulk': 'bulk',
  '/bulk-solutions': 'bulk',
  '/bulk.html': 'bulk',
  '/stores': 'stores',
  '/our-stores': 'stores',
  '/stores.html': 'stores',
  '/blogs': 'blogs',
  '/blogs.html': 'blogs',
  '/contact': 'contact',
  '/contact-us': 'contact',
  '/contact.html': 'contact'
};

async function findProductForUrlPath(cleanPath) {
  if (!cleanPath || path.extname(cleanPath)) return null;
  const parts = cleanPath.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
  if (parts.length !== 2) return null;

  const [seg1, seg2] = parts;
  if (seg1 === 'api' || seg1 === 'Images' || seg1 === 'blogs' || seg1 === 'categories') {
    return null;
  }

  // Legacy /products/:slug or canonical /:categorySlug/:productSlug
  if (seg1 === 'products') {
    return db.queryOne(`
      SELECT p.*, c.name as category_name, c.slug as category_slug
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE p.slug = ? OR p.id = ?
    `, [seg2, seg2]);
  }

  return db.queryOne(`
    SELECT p.*, c.name as category_name, c.slug as category_slug
    FROM products p
    JOIN categories c ON p.category_id = c.id
    WHERE (c.slug = ? OR c.id = ?) AND (p.slug = ? OR p.id = ?)
  `, [seg1, seg1, seg2, seg2]);
}

async function getSeoMetadataForRequest(reqPath, baseUrl) {
  const cleanPath = reqPath.split('?')[0];
  let seo = {
    title: 'KTECH Home Appliances | Quality Kitchen Solutions',
    description: 'Explore KTECH range of Cookware, Tri-Ply Cookware, LPG Gas Stoves, Electrical Appliances, Dinner Sets, Drinkware, Insulated Hot & Lunch Boxes, Storage Containers & Stainless Steel Combo Sets.',
    keywords: 'ktech home appliances, cookware, tri-ply cookware, lpg gas stoves, electrical appliances, insulated hot boxes, insulated lunch boxes, storage containers',
    robots: 'index, follow',
    canonical: `${baseUrl}${cleanPath === '/index.html' ? '/' : cleanPath}`,
    ogTitle: null,
    ogDescription: null,
    ogImage: `${baseUrl}/Images/Home/hero-showcase.png`,
    ogType: 'website',
    jsonLd: null
  };

  try {
    // 1. Dynamic Product Detail Page (/:categorySlug/:productSlug or /products/:slug)
    const p = await findProductForUrlPath(cleanPath);
    if (p) {
      const imgUrl = `${baseUrl}${encodeWebPath(p.image)}`;
      const catSlug = p.category_slug || p.category_id || 'cookware';
      const defaultPath = `/${catSlug}/${p.slug}`;
      const canonical = p.canonical_url && !p.canonical_url.startsWith('/products/')
        ? (p.canonical_url.startsWith('http') ? p.canonical_url : `${baseUrl}${p.canonical_url}`)
        : `${baseUrl}${defaultPath}`;
      seo.title = p.seo_title || `${p.name} | KTECH Home Appliances`;
      seo.description = p.seo_description || p.short_description || seo.description;
      seo.keywords = p.seo_keywords || `${p.name}, ${p.category_name || 'kitchenware'}`;
      seo.robots = p.robots_meta || 'index, follow';
      seo.canonical = canonical;
      seo.ogTitle = p.og_title || seo.title;
      seo.ogDescription = p.og_description || seo.description;
      seo.ogImage = imgUrl;
      seo.ogType = 'product';
      seo.jsonLd = [
        {
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: p.name,
          image: imgUrl,
          description: p.short_description || p.seo_description || p.name,
          category: p.category_name || 'Kitchenware',
          brand: { '@type': 'Brand', name: (p.brand && String(p.brand).trim()) || 'KTECH Home Appliances' },
          url: canonical
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${baseUrl}/` },
            ...(p.category_name ? [{ '@type': 'ListItem', position: 2, name: p.category_name, item: `${baseUrl}/categories/${catSlug}` }] : []),
            { '@type': 'ListItem', position: p.category_name ? 3 : 2, name: p.name, item: canonical }
          ]
        }
      ];
      return seo;
    }

    // 2. Dynamic Category Page (/categories/:slug)
    if (cleanPath.startsWith('/categories/') && !path.extname(cleanPath)) {
      const catSlug = cleanPath.replace('/categories/', '').split('/').filter(Boolean)[0];
      const c = await db.queryOne('SELECT * FROM categories WHERE slug = ? OR id = ?', [catSlug, catSlug]);
      if (c) {
        const canonical = `${baseUrl}/categories/${c.slug}`;
        seo.title = c.seo_title || `${c.name} | KTECH Home Appliances`;
        seo.description = c.seo_description || c.description || seo.description;
        seo.keywords = c.seo_keywords || `${c.name}, ktech ${c.name}, wholesale kitchenware`;
        seo.ogTitle = seo.title;
        seo.ogDescription = seo.description;
        seo.ogImage = `${baseUrl}${encodeWebPath(c.image)}`;
        seo.canonical = canonical;
        seo.jsonLd = {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: c.name,
          description: seo.description,
          url: canonical
        };
        return seo;
      }
    }

    // 2b. Dynamic Blog Category Page (/blogs/category/:slug) & Blog Article Page (/blogs/:slug)
    if (cleanPath.startsWith('/blogs/category/') && !path.extname(cleanPath)) {
      const catSlug = decodeURIComponent(cleanPath.replace('/blogs/category/', '').split('/')[0] || '');
      const catMeta = findBlogCategoryMeta(catSlug);
      if (catMeta) {
        seo.title = `${catMeta.name} Articles & Guides | KTECH Blog`;
        seo.description = catMeta.description;
        seo.keywords = `${catMeta.name}, ktech blog, kitchenware guides, ${catMeta.slug}`;
        seo.ogTitle = seo.title;
        seo.ogDescription = seo.description;
        seo.ogImage = `${baseUrl}${encodeWebPath(catMeta.image)}`;
        seo.canonical = `${baseUrl}/blogs/category/${catMeta.slug}`;
        return seo;
      }
    }

    if (cleanPath.startsWith('/blogs/') && !path.extname(cleanPath)) {
      const blogSlug = decodeURIComponent(cleanPath.replace('/blogs/', '').split('/')[0]);
      const b = await db.queryOne("SELECT * FROM blogs WHERE (slug = ? OR id = ?) AND status = 'published'", [blogSlug, blogSlug]);
      if (b) {
        const canonical = `${baseUrl}/blogs/${b.slug}`;
        const heroMedia = b.banner_image || b.image;
        seo.title = b.seo_title || `${b.title} | KTECH Home Appliances`;
        seo.description = b.seo_description || b.excerpt || seo.description;
        seo.keywords = `${b.category}, ${b.title}, ktech home appliances, kitchen guide`;
        seo.ogTitle = seo.title;
        seo.ogDescription = seo.description;
        seo.ogType = 'article';
        seo.ogImage = heroMedia ? `${baseUrl}${encodeWebPath(heroMedia)}` : seo.ogImage;
        seo.canonical = canonical;
        seo.jsonLd = {
          '@context': 'https://schema.org',
          '@type': 'BlogPosting',
          headline: b.title,
          description: seo.description,
          image: seo.ogImage,
          author: { '@type': 'Organization', name: b.author || 'KTECH Home Appliances' },
          url: canonical
        };
        return seo;
      }
    }

    // 3. Static / CMS Page SEO from `page_seo`
    const pageKey = ROUTE_TO_PAGE_KEY[cleanPath];
    if (pageKey) {
      const ps = await db.queryOne('SELECT * FROM page_seo WHERE page_key = ?', [pageKey]);
      if (ps) {
        const canonical = ps.canonical_url
          ? (ps.canonical_url.startsWith('http') ? ps.canonical_url : `${baseUrl}${ps.canonical_url}`)
          : `${baseUrl}${ps.path}`;
        seo.title = ps.seo_title || seo.title;
        seo.description = ps.seo_description || seo.description;
        seo.keywords = ps.seo_keywords || seo.keywords;
        seo.robots = ps.robots_meta || 'index, follow';
        seo.canonical = canonical;
        seo.ogTitle = ps.og_title || ps.seo_title || seo.title;
        seo.ogDescription = ps.og_description || ps.seo_description || seo.description;
        seo.ogImage = ps.og_image ? `${baseUrl}${encodeWebPath(ps.og_image)}` : seo.ogImage;

        if (pageKey === 'home') {
          seo.jsonLd = {
            '@context': 'https://schema.org',
            '@type': 'Organization',
            name: 'KTECH Home Appliances',
            url: `${baseUrl}/`,
            logo: `${baseUrl}/Images/Home/ktech-logo-hires.png`,
            telephone: '+91-77088-78603',
            email: 'sales@ktechappliances.com',
            address: {
              '@type': 'PostalAddress',
              addressLocality: 'Coimbatore',
              addressRegion: 'Tamil Nadu',
              postalCode: '641001',
              addressCountry: 'IN'
            }
          };
        }
      }
    }
  } catch (err) {
    console.warn('SEO lookup fallback:', err.message);
  }

  return seo;
}

async function injectSeoIntoHtml(htmlContent, req, originalPathname) {
  if (originalPathname === '/admin' || originalPathname === '/admin.html') {
    return htmlContent.replace('</head>', `  <meta name="robots" content="noindex, nofollow">\n</head>`);
  }

  const proto = req.headers['x-forwarded-proto'] || 'http';
  const host = req.headers.host || `localhost:${PORT}`;
  const baseUrl = `${proto}://${host}`;
  const seo = await getSeoMetadataForRequest(originalPathname, baseUrl);

  let out = htmlContent;
  if (/<title>[\s\S]*?<\/title>/i.test(out)) {
    out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(seo.title)}</title>`);
  } else {
    out = out.replace('</head>', `  <title>${escapeHtml(seo.title)}</title>\n</head>`);
  }

  out = out.replace(/<meta\s+name=["']description["'][^>]*>\s*/gi, '');
  out = out.replace(/<meta\s+name=["']keywords["'][^>]*>\s*/gi, '');
  out = out.replace(/<meta\s+name=["']robots["'][^>]*>\s*/gi, '');
  out = out.replace(/<link\s+rel=["']canonical["'][^>]*>\s*/gi, '');

  const metaTags = [
    `  <meta name="description" content="${escapeHtml(seo.description)}">`,
    `  <meta name="keywords" content="${escapeHtml(seo.keywords)}">`,
    `  <meta name="robots" content="${escapeHtml(seo.robots)}">`,
    `  <link rel="canonical" href="${escapeHtml(seo.canonical)}">`,
    `  <meta property="og:type" content="${escapeHtml(seo.ogType)}">`,
    `  <meta property="og:site_name" content="KTECH Home Appliances">`,
    `  <meta property="og:title" content="${escapeHtml(seo.ogTitle || seo.title)}">`,
    `  <meta property="og:description" content="${escapeHtml(seo.ogDescription || seo.description)}">`,
    `  <meta property="og:image" content="${escapeHtml(seo.ogImage)}">`,
    `  <meta property="og:url" content="${escapeHtml(seo.canonical)}">`,
    `  <meta name="twitter:card" content="summary_large_image">`,
    `  <meta name="twitter:title" content="${escapeHtml(seo.ogTitle || seo.title)}">`,
    `  <meta name="twitter:description" content="${escapeHtml(seo.ogDescription || seo.description)}">`,
    `  <meta name="twitter:image" content="${escapeHtml(seo.ogImage)}">`
  ];

  if (seo.jsonLd) {
    metaTags.push(`  <script type="application/ld+json">${JSON.stringify(seo.jsonLd)}</script>`);
  }

  out = out.replace('</head>', `${metaTags.join('\n')}\n</head>`);
  return out;
}

// ==========================================
// HTTP SERVER REQUEST HANDLER
// ==========================================
const server = http.createServer(async (req, res) => {
  setSecurityHeaders(req, res);
  setCorsHeaders(req, res);

  if (req.method === 'HEAD') {
    const origEnd = res.end.bind(res);
    res.end = () => origEnd();
  }

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const isGetOrHead = req.method === 'GET' || req.method === 'HEAD';

  const parsedUrl = url.parse(req.url, true);
  const originalPathname = parsedUrl.pathname || '/';
  let pathname = originalPathname;
  const query = parsedUrl.query;

  try {
    await ensureReady();
  } catch (initErr) {
    console.error('Database initialization error:', initErr);
    if (pathname.startsWith('/api/')) {
      return sendJson(res, 500, { success: false, error: 'Database initialization error: ' + initErr.message });
    }
  }

  // ------------------------------------------
  // CRAWLER SEO ROUTES (/robots.txt, /sitemap.xml)
  // ------------------------------------------
  if (pathname === '/robots.txt' && req.method === 'GET') {
    const proto = req.headers['x-forwarded-proto'] || 'http';
    const host = req.headers.host || `localhost:${PORT}`;
    const txt = [
      'User-agent: *',
      'Allow: /',
      'Disallow: /admin',
      'Disallow: /api/',
      '',
      `Sitemap: ${proto}://${host}/sitemap.xml`
    ].join('\n');
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(txt);
    return;
  }

  if (pathname === '/sitemap.xml' && req.method === 'GET') {
    try {
      const proto = req.headers['x-forwarded-proto'] || 'http';
      const host = req.headers.host || `localhost:${PORT}`;
      const base = `${proto}://${host}`;
      const urls = [];

      const pages = await db.queryAll('SELECT path, updated_at, robots_meta FROM page_seo');
      pages.forEach(pg => {
        if (pg.robots_meta && pg.robots_meta.includes('noindex')) return;
        urls.push({
          loc: `${base}${pg.path}`,
          lastmod: (pg.updated_at || new Date().toISOString()).slice(0, 10),
          priority: pg.path === '/' ? '1.0' : '0.8'
        });
      });

      const cats = await db.queryAll('SELECT slug, updated_at FROM categories ORDER BY order_num ASC');
      cats.forEach(c => {
        urls.push({
          loc: `${base}/categories/${c.slug}`,
          lastmod: (c.updated_at || new Date().toISOString()).slice(0, 10),
          priority: '0.8'
        });
      });

      const prods = await db.queryAll(`
        SELECT p.slug, p.updated_at, p.robots_meta, c.slug as category_slug
        FROM products p
        JOIN categories c ON p.category_id = c.id
        WHERE p.status = 'published'
      `);
      prods.forEach(p => {
        if (p.robots_meta && p.robots_meta.includes('noindex')) return;
        urls.push({
          loc: `${base}/${p.category_slug}/${p.slug}`,
          lastmod: (p.updated_at || new Date().toISOString()).slice(0, 10),
          priority: '0.9'
        });
      });

      BLOG_CATEGORIES.forEach(bc => {
        urls.push({
          loc: `${base}/blogs/category/${bc.slug}`,
          lastmod: new Date().toISOString().slice(0, 10),
          priority: '0.6'
        });
      });

      const publishedBlogs = await db.queryAll("SELECT slug, published_at, created_at FROM blogs WHERE status = 'published'");
      publishedBlogs.forEach(b => {
        urls.push({
          loc: `${base}/blogs/${b.slug}`,
          lastmod: (b.published_at || b.created_at || new Date().toISOString()).slice(0, 10),
          priority: '0.7'
        });
      });

      const xml =
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
        urls.map(u => `  <url>\n    <loc>${escapeXml(u.loc)}</loc>\n    <lastmod>${u.lastmod}</lastmod>\n    <priority>${u.priority}</priority>\n  </url>`).join('\n') +
        `\n</urlset>`;
      res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8' });
      res.end(xml);
      return;
    } catch (err) {
      res.writeHead(500);
      res.end(err.message);
      return;
    }
  }

  // ------------------------------------------
  // REST API ROUTES
  // ------------------------------------------
  if (pathname.startsWith('/api/')) {
    if (pathname === '/api/health' && isGetOrHead) {
      return sendJson(res, 200, {
        status: 'ok',
        app: 'KTECH Home Appliances',
        database: db.isTurso ? 'Turso (libSQL Cloud)' : 'Local SQLite (node:sqlite)',
        emailAlerts: process.env.RESEND_API_KEY ? 'Resend Connected' : 'Not Configured',
        port: PORT,
        time: new Date().toISOString()
      });
    }

    // ADMIN AUTHENTICATION
    if (pathname === '/api/admin/login' && req.method === 'POST') {
      if (!enforceSameOriginAndJson(req, res)) return;
      try {
        const ip = getClientIp(req);
        const rl = await checkRateLimit(`login:${ip}`, 8, 15 * 60 * 1000);
        if (!rl.allowed) {
          await recordAuditLog({ action: 'admin_login_rate_limited', target: ip, req, status: 'blocked' });
          return sendJson(
            res,
            429,
            { success: false, error: `Too many login attempts. Please wait ${rl.retryAfterSec}s before trying again.` },
            { 'Retry-After': String(rl.retryAfterSec) }
          );
        }

        const body = await parseRequestBody(req);
        const username = String(body.username || '').trim();
        const password = String(body.password || '');
        if (!username || !password) {
          return sendJson(res, 400, { success: false, error: 'Login ID and Password are required.' });
        }

        const user = await db.queryOne('SELECT * FROM users WHERE username = ?', [username]);
        if (user && user.locked_until && Number(user.locked_until) > Date.now()) {
          const waitSec = Math.max(1, Math.ceil((Number(user.locked_until) - Date.now()) / 1000));
          await recordAuditLog({ actor: username, action: 'admin_login_locked', target: username, req, status: 'blocked' });
          return sendJson(
            res,
            429,
            { success: false, error: `Account temporarily locked due to repeated failures. Retry in ${Math.ceil(waitSec / 60)} min.` },
            { 'Retry-After': String(waitSec) }
          );
        }

        if (!user || !db.verifyPassword(password, user.password_hash)) {
          if (user) {
            const nextFails = Number(user.failed_login_attempts || 0) + 1;
            const lockUntil = nextFails >= 5 ? String(Date.now() + 15 * 60 * 1000) : null;
            await db.run(
              'UPDATE users SET failed_login_attempts = ?, locked_until = ? WHERE id = ?',
              [nextFails, lockUntil, user.id]
            );
          }
          await recordAuditLog({ actor: username, action: 'admin_login_failed', target: username, req, status: 'denied' });
          return sendJson(res, 401, { success: false, error: 'Invalid Login ID or Password.' });
        }

        if (Number(user.failed_login_attempts || 0) > 0 || user.locked_until) {
          await db.run('UPDATE users SET failed_login_attempts = 0, locked_until = NULL WHERE id = ?', [user.id]);
        }

        const token = createSessionToken(user);
        await recordAuditLog({ actor: user.username, action: 'admin_login_success', target: user.username, req });
        return sendJson(
          res,
          200,
          {
            success: true,
            user: {
              id: user.id,
              username: user.username,
              role: user.role,
              mustChangePassword: Boolean(user.must_change_password)
            }
          },
          { 'Set-Cookie': buildAdminCookie(req, token, 86400) }
        );
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (pathname === '/api/admin/logout' && req.method === 'POST') {
      if (!enforceSameOriginAndJson(req, res)) return;
      const admin = await getAuthenticatedAdmin(req);
      if (admin && admin.id) {
        await db.run('UPDATE users SET token_version = COALESCE(token_version, 1) + 1 WHERE id = ?', [admin.id]);
        await recordAuditLog({ actor: admin.username, action: 'admin_logout', target: admin.username, req });
      }
      return sendJson(
        res,
        200,
        { success: true },
        { 'Set-Cookie': buildAdminCookie(req, '', 0) }
      );
    }

    if (pathname === '/api/admin/change-password' && req.method === 'POST') {
      if (!enforceSameOriginAndJson(req, res)) return;
      const admin = await requireAdmin(req, res);
      if (!admin) return;
      try {
        const body = await parseRequestBody(req);
        const currentPassword = String(body.currentPassword || '');
        const newPassword = String(body.newPassword || '');
        if (!currentPassword || !newPassword) {
          return sendJson(res, 400, { success: false, error: 'Current password and new password are required.' });
        }
        if (
          newPassword.length < 10 ||
          !/[A-Z]/.test(newPassword) ||
          !/[a-z]/.test(newPassword) ||
          !/[0-9]/.test(newPassword) ||
          newPassword.toLowerCase() === 'admin'
        ) {
          return sendJson(res, 400, {
            success: false,
            error: 'New password must be at least 10 characters and include uppercase, lowercase, and a number.'
          });
        }
        const userRow = await db.queryOne('SELECT * FROM users WHERE id = ?', [admin.id]);
        if (!userRow || !db.verifyPassword(currentPassword, userRow.password_hash)) {
          await recordAuditLog({ actor: admin.username, action: 'admin_password_change_failed', target: admin.username, req, status: 'denied' });
          return sendJson(res, 401, { success: false, error: 'Current password is incorrect.' });
        }
        const nextTv = Number(userRow.token_version || 1) + 1;
        await db.run(
          `UPDATE users SET password_hash = ?, must_change_password = 0, password_changed_at = datetime('now'), token_version = ? WHERE id = ?`,
          [db.hashPassword(newPassword), nextTv, admin.id]
        );
        const freshToken = createSessionToken({ ...userRow, token_version: nextTv });
        await recordAuditLog({ actor: admin.username, action: 'admin_password_changed', target: admin.username, req });
        return sendJson(
          res,
          200,
          { success: true, message: 'Admin password updated and prior sessions revoked.' },
          { 'Set-Cookie': buildAdminCookie(req, freshToken, 86400) }
        );
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (pathname === '/api/admin/session' && isGetOrHead) {
      const admin = await getAuthenticatedAdmin(req);
      return sendJson(res, 200, {
        success: true,
        authenticated: Boolean(admin),
        user: admin ? { username: admin.username, role: admin.role, mustChangePassword: admin.mustChangePassword } : null
      });
    }

    if (pathname === '/api/admin/system-status' && isGetOrHead) {
      const admin = await requireAdmin(req, res);
      if (!admin) return;
      return sendJson(res, 200, {
        success: true,
        dbMode: db.mode,
        isTurso: db.isTurso,
        isVercel: Boolean(process.env.VERCEL),
        emailConfigured: Boolean(process.env.RESEND_API_KEY),
        webhookConfigured: Boolean(process.env.ENQUIRY_WEBHOOK_URL),
        notifyTo: process.env.NOTIFY_TO_EMAIL || 'sales@ktechappliances.com',
        mustChangePassword: admin.mustChangePassword
      });
    }

    if (pathname === '/api/admin/audit-logs' && isGetOrHead) {
      const admin = await requireAdmin(req, res);
      if (!admin) return;
      try {
        const logs = await db.queryAll('SELECT id, actor, action, target, details, ip_address, status, created_at FROM audit_logs ORDER BY id DESC LIMIT 120');
        return sendJson(res, 200, { success: true, count: logs.length, logs });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (pathname === '/api/admin/privacy/purge-expired' && req.method === 'POST') {
      if (!enforceSameOriginAndJson(req, res)) return;
      const admin = await requireAdmin(req, res);
      if (!admin) return;
      try {
        const body = await parseRequestBody(req);
        const days = Math.max(90, parseInt(body.retentionDays, 10) || 730);
        const enqRes = await db.run(
          `DELETE FROM enquiries WHERE status IN ('closed', 'quoted', 'contacted') AND created_at < datetime('now', '-' || ? || ' days')`,
          [days]
        );
        const quoRes = await db.run(
          `DELETE FROM quotes WHERE status IN ('closed', 'quoted', 'contacted') AND created_at < datetime('now', '-' || ? || ' days')`,
          [days]
        );
        const deletedTotal = Number(enqRes.changes || 0) + Number(quoRes.changes || 0);
        await recordAuditLog({
          actor: admin.username,
          action: 'privacy_retention_purge',
          target: `${days}d`,
          details: `Purged ${enqRes.changes || 0} enquiries, ${quoRes.changes || 0} quotes`,
          req
        });
        return sendJson(res, 200, {
          success: true,
          message: `Retention check complete: purged ${deletedTotal} closed lead record(s) older than ${days} days.`
        });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (pathname === '/api/admin/reseed' && req.method === 'POST') {
      if (!enforceSameOriginAndJson(req, res)) return;
      const admin = await requireAdmin(req, res);
      if (!admin) return;
      try {
        await seedDatabase();
        await recordAuditLog({ actor: admin.username, action: 'admin_reseed', target: db.mode, req });
        return sendJson(res, 200, { success: true, message: `Catalogue synchronized cleanly to ${db.mode.toUpperCase()} database.` });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    // DEDICATED SINGLE-IMAGE UPLOAD ENDPOINT (Prevents 4.5MB Serverless Payload Limit & Persists to DB)
    if (pathname === '/api/admin/upload-image' && req.method === 'POST') {
      if (!enforceSameOriginAndJson(req, res)) return;
      const admin = await requireAdmin(req, res);
      if (!admin) return;
      try {
        const data = await parseRequestBody(req);
        if (!data.imageData || typeof data.imageData !== 'string') {
          return sendJson(res, 400, { success: false, error: 'Missing imageData payload.' });
        }

        const kind = data.kind === 'category' ? 'category' : (data.kind === 'blog' ? 'blog' : 'product');
        const catIdOrSlug = String(data.category_id || '').trim();
        let catName = String(data.categoryName || '').trim() || 'Cookware';
        if (catIdOrSlug && kind !== 'blog') {
          const catRow = await db.queryOne('SELECT name FROM categories WHERE id = ? OR slug = ?', [catIdOrSlug, catIdOrSlug]);
          if (catRow && catRow.name) catName = catRow.name;
        }

        let saved;
        if (kind === 'category') {
          saved = saveCategoryUploadedImage({
            baseDir: WRITABLE_IMG_BASE,
            categoryName: catName,
            dataUrlOrBase64: data.imageData,
            avoidStaticDir: AVOID_STATIC_DIR,
            returnMeta: true
          });
        } else if (kind === 'blog') {
          const blogTitle = String(data.blogTitle || data.productName || 'KTECH Blog').trim() || 'KTECH Blog';
          const variant = data.variant === 'cover' ? 'cover' : 'banner';
          saved = saveBlogUploadedImage({
            baseDir: WRITABLE_IMG_BASE,
            blogTitle,
            variant,
            dataUrlOrBase64: data.imageData,
            avoidStaticDir: AVOID_STATIC_DIR,
            returnMeta: true
          });
        } else {
          const prodName = String(data.productName || 'KTECH Product').trim() || 'KTECH Product';
          const index = Math.max(0, parseInt(data.index, 10) || 0);
          saved = saveProductUploadedImage({
            baseDir: WRITABLE_IMG_BASE,
            categoryName: catName,
            productName: prodName,
            dataUrlOrBase64: data.imageData,
            index,
            avoidStaticDir: AVOID_STATIC_DIR,
            returnMeta: true
          });
        }

        await persistMediaAsset(saved.webPath, saved.buffer, saved.mime);
        return sendJson(res, 200, {
          success: true,
          webPath: saved.webPath,
          mimeType: saved.mime,
          sizeBytes: saved.buffer.length
        });
      } catch (err) {
        return sendJson(res, 400, { success: false, error: err.message });
      }
    }

    // ADMIN BLOGS CRUD
    if (pathname === '/api/admin/blogs' && isGetOrHead) {
      const admin = await requireAdmin(req, res);
      if (!admin) return;
      try {
        const blogs = await db.queryAll('SELECT * FROM blogs ORDER BY featured DESC, published_at DESC, created_at DESC');
        return sendJson(res, 200, { success: true, count: blogs.length, blogs, categories: BLOG_CATEGORIES });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (pathname === '/api/admin/blogs' && req.method === 'POST') {
      if (!enforceSameOriginAndJson(req, res)) return;
      const admin = await requireAdmin(req, res);
      if (!admin) return;
      try {
        const data = await parseRequestBody(req);
        const title = String(data.title || '').trim().slice(0, 220);
        const rawCat = String(data.category || '').trim();
        const matchedCat = findBlogCategoryMeta(rawCat);
        const category = matchedCat ? matchedCat.name : rawCat;
        if (!title) return sendJson(res, 400, { success: false, error: 'Blog Title is required.' });
        if (!category) return sendJson(res, 400, { success: false, error: 'Blog Category is required.' });

        const id = 'blog-' + Date.now().toString(36) + '-' + Math.floor(100 + Math.random() * 900);
        const slug = await makeUniqueBlogSlug(data.slug || title);
        const excerpt = String(data.excerpt || '').trim().slice(0, 600);
        const content = String(data.content || '').trim();
        const author = String(data.author || 'KTECH Editorial Team').trim().slice(0, 120) || 'KTECH Editorial Team';
        const readTime = String(data.read_time || '4 min read').trim().slice(0, 40) || '4 min read';
        const featured = data.featured === 1 || data.featured === true || data.featured === '1' ? 1 : 0;
        const status = data.status === 'draft' ? 'draft' : 'published';
        const seoTitle = String(data.seo_title || '').trim().slice(0, 160);
        const seoDescription = String(data.seo_description || '').trim().slice(0, 320);

        const faqsArr = Array.isArray(data.faqs) ? data.faqs : parseJsonSafe(data.faqs, []);
        const faqsJson = JSON.stringify(Array.isArray(faqsArr) ? faqsArr.filter(x => x && x.q && x.a) : []);

        let bannerPath = String(data.banner_image || '').trim();
        if (data.bannerUpload && typeof data.bannerUpload === 'string') {
          const savedBanner = saveBlogUploadedImage({
            baseDir: WRITABLE_IMG_BASE,
            blogTitle: title,
            variant: 'banner',
            dataUrlOrBase64: data.bannerUpload,
            avoidStaticDir: AVOID_STATIC_DIR,
            returnMeta: true
          });
          await persistMediaAsset(savedBanner.webPath, savedBanner.buffer, savedBanner.mime);
          bannerPath = savedBanner.webPath;
        }
        if (bannerPath) await hydrateMediaToDisk([bannerPath]);

        let coverPath = String(data.image || '').trim();
        if (data.imageUpload && typeof data.imageUpload === 'string') {
          const savedCover = saveBlogUploadedImage({
            baseDir: WRITABLE_IMG_BASE,
            blogTitle: title,
            variant: 'cover',
            dataUrlOrBase64: data.imageUpload,
            avoidStaticDir: AVOID_STATIC_DIR,
            returnMeta: true
          });
          await persistMediaAsset(savedCover.webPath, savedCover.buffer, savedCover.mime);
          coverPath = savedCover.webPath;
        }
        if (!bannerPath && !coverPath) {
          bannerPath = matchedCat?.image || '/Images/Home/blog-pressure-cooker.jpg';
          coverPath = bannerPath;
        } else if (!bannerPath) {
          bannerPath = coverPath;
        } else if (!coverPath) {
          coverPath = bannerPath;
        }
        await hydrateMediaToDisk([bannerPath, coverPath]);

        await db.run(`
          INSERT INTO blogs (
            id, title, slug, category, excerpt, content, image, banner_image,
            author, read_time, featured, faqs, seo_title, seo_description, status,
            published_at, updated_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
        `, [
          id, title, slug, category, excerpt, content, coverPath, bannerPath,
          author, readTime, featured, faqsJson, seoTitle, seoDescription, status
        ]);

        const created = await db.queryOne('SELECT * FROM blogs WHERE id = ?', [id]);
        await recordAuditLog({ actor: admin.username, action: 'admin_blog_created', target: id, details: `${title} [${category}]`, req });
        return sendJson(res, 201, { success: true, message: 'Blog article published cleanly!', blog: created });
      } catch (err) {
        return sendJson(res, 400, { success: false, error: err.message });
      }
    }

    if (pathname.startsWith('/api/admin/blogs/') && (req.method === 'PUT' || req.method === 'POST')) {
      if (!enforceSameOriginAndJson(req, res)) return;
      const admin = await requireAdmin(req, res);
      if (!admin) return;
      const blogId = decodeURIComponent(pathname.replace('/api/admin/blogs/', '').trim());
      try {
        const existing = await db.queryOne('SELECT * FROM blogs WHERE id = ?', [blogId]);
        if (!existing) return sendJson(res, 404, { success: false, error: 'Blog post not found.' });

        const data = await parseRequestBody(req);
        const title = data.title !== undefined ? String(data.title).trim().slice(0, 220) : existing.title;
        if (!title) return sendJson(res, 400, { success: false, error: 'Blog Title cannot be empty.' });

        const rawCat = data.category !== undefined ? String(data.category).trim() : existing.category;
        const matchedCat = findBlogCategoryMeta(rawCat);
        const category = matchedCat ? matchedCat.name : rawCat;
        const slug = data.slug !== undefined ? await makeUniqueBlogSlug(data.slug || title, blogId) : existing.slug;
        const excerpt = data.excerpt !== undefined ? String(data.excerpt).trim().slice(0, 600) : existing.excerpt;
        const content = data.content !== undefined ? String(data.content).trim() : existing.content;
        const author = data.author !== undefined ? (String(data.author).trim().slice(0, 120) || 'KTECH Editorial Team') : existing.author;
        const readTime = data.read_time !== undefined ? (String(data.read_time).trim().slice(0, 40) || '4 min read') : existing.read_time;
        const featured = data.featured !== undefined ? (data.featured === 1 || data.featured === true || data.featured === '1' ? 1 : 0) : (existing.featured || 0);
        const status = data.status === 'draft' ? 'draft' : (data.status === 'published' ? 'published' : existing.status);
        const seoTitle = data.seo_title !== undefined ? String(data.seo_title).trim().slice(0, 160) : (existing.seo_title || '');
        const seoDescription = data.seo_description !== undefined ? String(data.seo_description).trim().slice(0, 320) : (existing.seo_description || '');

        const faqsArr = data.faqs !== undefined
          ? (Array.isArray(data.faqs) ? data.faqs : parseJsonSafe(data.faqs, []))
          : parseJsonSafe(existing.faqs, []);
        const faqsJson = JSON.stringify(Array.isArray(faqsArr) ? faqsArr.filter(x => x && x.q && x.a) : []);

        let bannerPath = data.banner_image !== undefined ? String(data.banner_image).trim() : (existing.banner_image || existing.image);
        if (data.bannerUpload && typeof data.bannerUpload === 'string') {
          const savedBanner = saveBlogUploadedImage({
            baseDir: WRITABLE_IMG_BASE,
            blogTitle: title,
            variant: 'banner',
            dataUrlOrBase64: data.bannerUpload,
            avoidStaticDir: AVOID_STATIC_DIR,
            returnMeta: true
          });
          await persistMediaAsset(savedBanner.webPath, savedBanner.buffer, savedBanner.mime);
          bannerPath = savedBanner.webPath;
        }

        let coverPath = data.image !== undefined ? String(data.image).trim() : (existing.image || bannerPath);
        if (data.imageUpload && typeof data.imageUpload === 'string') {
          const savedCover = saveBlogUploadedImage({
            baseDir: WRITABLE_IMG_BASE,
            blogTitle: title,
            variant: 'cover',
            dataUrlOrBase64: data.imageUpload,
            avoidStaticDir: AVOID_STATIC_DIR,
            returnMeta: true
          });
          await persistMediaAsset(savedCover.webPath, savedCover.buffer, savedCover.mime);
          coverPath = savedCover.webPath;
        }
        if (!bannerPath) bannerPath = coverPath || matchedCat?.image || '/Images/Home/blog-pressure-cooker.jpg';
        if (!coverPath) coverPath = bannerPath;
        await hydrateMediaToDisk([bannerPath, coverPath]);

        const removedImgs = [existing.banner_image, existing.image].filter(oldP =>
          oldP && oldP !== bannerPath && oldP !== coverPath && oldP.startsWith('/Images/Blogs/')
        );
        if (removedImgs.length) {
          removedImgs.forEach(rp => {
            const disk = resolveWebToDisk(WRITABLE_IMG_BASE, rp);
            if (disk && fs.existsSync(disk)) try { fs.unlinkSync(disk); } catch (_) {}
          });
          await removeMediaAssets(removedImgs);
        }

        await db.run(`
          UPDATE blogs SET
            title = ?, slug = ?, category = ?, excerpt = ?, content = ?,
            image = ?, banner_image = ?, author = ?, read_time = ?, featured = ?,
            faqs = ?, seo_title = ?, seo_description = ?, status = ?, updated_at = datetime('now')
          WHERE id = ?
        `, [
          title, slug, category, excerpt, content,
          coverPath, bannerPath, author, readTime, featured,
          faqsJson, seoTitle, seoDescription, status, blogId
        ]);

        const updated = await db.queryOne('SELECT * FROM blogs WHERE id = ?', [blogId]);
        await recordAuditLog({ actor: admin.username, action: 'admin_blog_updated', target: blogId, details: `${title} [${category}]`, req });
        return sendJson(res, 200, { success: true, message: 'Blog article updated cleanly.', blog: updated });
      } catch (err) {
        return sendJson(res, 400, { success: false, error: err.message });
      }
    }

    if (pathname.startsWith('/api/admin/blogs/') && req.method === 'DELETE') {
      if (!enforceSameOriginAndJson(req, res)) return;
      const admin = await requireAdmin(req, res);
      if (!admin) return;
      const blogId = decodeURIComponent(pathname.replace('/api/admin/blogs/', '').trim());
      try {
        const existing = await db.queryOne('SELECT * FROM blogs WHERE id = ?', [blogId]);
        if (!existing) return sendJson(res, 404, { success: false, error: 'Blog article not found.' });

        await db.run('DELETE FROM blogs WHERE id = ?', [blogId]);
        const mediaToClean = [existing.banner_image, existing.image].filter(p => p && p.startsWith('/Images/Blogs/'));
        mediaToClean.forEach(rp => {
          const disk = resolveWebToDisk(WRITABLE_IMG_BASE, rp);
          if (disk && fs.existsSync(disk)) try { fs.unlinkSync(disk); } catch (_) {}
        });
        await removeMediaAssets(mediaToClean);

        await recordAuditLog({ actor: admin.username, action: 'admin_blog_deleted', target: blogId, details: existing.title, req });
        return sendJson(res, 200, { success: true, message: 'Blog article deleted.' });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    // ADMIN PRODUCTS CRUD (Strictly Listed Categories Only — Zero Subcategories & Zero SKU Exposure)
    if (pathname === '/api/admin/products' && isGetOrHead) {
      const admin = await requireAdmin(req, res);
      if (!admin) return;
      try {
        const rows = await db.queryAll(`
          SELECT p.*, c.name as category_name, c.slug as category_slug
          FROM products p
          LEFT JOIN categories c ON p.category_id = c.id
          ORDER BY p.updated_at DESC, p.created_at DESC
        `);
        const products = rows.map(stripPublicSkuFields);
        return sendJson(res, 200, { success: true, count: products.length, products });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (pathname === '/api/admin/products' && req.method === 'POST') {
      if (!enforceSameOriginAndJson(req, res)) return;
      const admin = await requireAdmin(req, res);
      if (!admin) return;
      try {
        const data = await parseRequestBody(req);
        const name = String(data.name || '').trim();
        const categoryId = String(data.category_id || '').trim();
        if (!name) return sendJson(res, 400, { success: false, error: 'Product Name is required.' });
        if (!categoryId) return sendJson(res, 400, { success: false, error: 'Please select one of the existing listed categories.' });

        const category = await db.queryOne('SELECT * FROM categories WHERE id = ? OR slug = ?', [categoryId, categoryId]);
        if (!category) {
          return sendJson(res, 400, { success: false, error: 'Invalid category. Products can only belong to listed categories.' });
        }

        const id = 'prod-' + Date.now().toString(36) + '-' + Math.floor(100 + Math.random() * 900);
        const slug = await makeUniqueSlug(data.slug || name);
        const brand = data.brand !== undefined && data.brand !== null
          ? (String(data.brand).trim().slice(0, 120) || null)
          : null;
        const price = Math.max(0, Number(data.price) || 0);
        const shortDesc = String(data.short_description || '').trim();
        const fullDesc = String(data.full_description || '').trim();
        const featured = data.featured === 0 || data.featured === false || data.featured === '0' ? 0 : 1;
        const status = data.status === 'draft' ? 'draft' : 'published';

        const featuresArr = Array.isArray(data.features)
          ? data.features.filter(Boolean)
          : String(data.features || '').split('\n').map(s => s.trim()).filter(Boolean);
        const variantsArr = Array.isArray(data.variants)
          ? data.variants.filter(Boolean)
          : String(data.variants || '').split(',').map(s => s.trim()).filter(Boolean);
        const specsObj = typeof data.specifications === 'object' && data.specifications !== null
          ? data.specifications
          : parseJsonSafe(data.specifications, {});

        let mainImageWeb = '';
        const hasInlineMainUpload = Boolean(data.imageUpload && typeof data.imageUpload === 'string');
        const hasPreUploadedMain = Boolean(data.imagePreUploaded && data.image && typeof data.image === 'string');

        if (hasInlineMainUpload) {
          const saved = saveProductUploadedImage({
            baseDir: WRITABLE_IMG_BASE,
            categoryName: category.name,
            productName: name,
            dataUrlOrBase64: data.imageUpload,
            index: 0,
            avoidStaticDir: AVOID_STATIC_DIR,
            returnMeta: true
          });
          await persistMediaAsset(saved.webPath, saved.buffer, saved.mime);
          mainImageWeb = saved.webPath;
        } else if (hasPreUploadedMain) {
          mainImageWeb = String(data.image).trim();
          await hydrateMediaToDisk([mainImageWeb]);
        } else {
          const seedSource = (data.image && String(data.image).trim()) || category.image || '/Images/categories/Cookware.png';
          await hydrateMediaToDisk([seedSource]);
          const synced = syncProductImages({
            baseDir: WRITABLE_IMG_BASE,
            targetCategoryName: category.name,
            targetProductName: name,
            currentImage: seedSource,
            currentGallery: [],
            skipMainSync: false
          });
          await syncMovedMediaAssets(synced.movedAssets);
          mainImageWeb = synced.image || category.image;
        }

        const galleryArr = [mainImageWeb];
        if (Array.isArray(data.uploadedGalleryPaths)) {
          await hydrateMediaToDisk(data.uploadedGalleryPaths);
          data.uploadedGalleryPaths.forEach(gp => {
            if (gp && typeof gp === 'string' && !galleryArr.includes(gp.trim())) {
              galleryArr.push(gp.trim());
            }
          });
        }
        if (Array.isArray(data.galleryUploads)) {
          for (let idx = 0; idx < data.galleryUploads.length; idx++) {
            const b64 = data.galleryUploads[idx];
            if (b64 && typeof b64 === 'string') {
              const savedGal = saveProductUploadedImage({
                baseDir: WRITABLE_IMG_BASE,
                categoryName: category.name,
                productName: name,
                dataUrlOrBase64: b64,
                index: galleryArr.length,
                avoidStaticDir: AVOID_STATIC_DIR,
                returnMeta: true
              });
              await persistMediaAsset(savedGal.webPath, savedGal.buffer, savedGal.mime);
              if (!galleryArr.includes(savedGal.webPath)) {
                galleryArr.push(savedGal.webPath);
              }
            }
          }
        }

        const seoTitle = String(data.seo_title || `${name} | ${category.name} - KTECH Home Appliances`).trim();
        const seoDescription = String(data.seo_description || shortDesc || `${name} by KTECH Home Appliances under ${category.name}. Request factory direct pricing.`).trim();
        const seoKeywords = String(data.seo_keywords || `${name}, ${category.name}, ktech ${category.name}`).trim();
        const imageAlt = String(data.image_alt || name).trim();
        const canonicalUrl = String(data.canonical_url || `/${category.slug}/${slug}`).trim();
        const ogTitle = String(data.og_title || seoTitle).trim();
        const ogDescription = String(data.og_description || seoDescription).trim();
        const robotsMeta = String(data.robots_meta || 'index, follow').trim();

        await db.run(`
          INSERT INTO products (
            id, name, slug, sku, brand, price, category_id, subcategory_id, short_description, full_description,
            image, gallery, specifications, features, variants, featured, status,
            seo_title, seo_description, seo_keywords, image_alt, canonical_url, og_title, og_description, robots_meta
          )
          VALUES (?, ?, ?, NULL, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
          id, name, slug, brand, price, category.id, shortDesc, fullDesc,
          mainImageWeb, JSON.stringify(galleryArr), JSON.stringify(specsObj), JSON.stringify(featuresArr), JSON.stringify(variantsArr),
          featured, status, seoTitle, seoDescription, seoKeywords, imageAlt, canonicalUrl, ogTitle, ogDescription, robotsMeta
        ]);

        const created = stripPublicSkuFields(await db.queryOne(`
          SELECT p.*, c.name as category_name, c.slug as category_slug
          FROM products p
          LEFT JOIN categories c ON p.category_id = c.id
          WHERE p.id = ?
        `, [id]));

        await recordAuditLog({ actor: admin.username, action: 'admin_product_created', target: id, details: name, req });
        return sendJson(res, 201, { success: true, message: 'Product saved cleanly with Category/Product URL & SEO!', product: created });
      } catch (err) {
        return sendJson(res, 400, { success: false, error: err.message });
      }
    }

    if (pathname.startsWith('/api/admin/products/') && (req.method === 'PUT' || req.method === 'POST')) {
      if (!enforceSameOriginAndJson(req, res)) return;
      const admin = await requireAdmin(req, res);
      if (!admin) return;
      const productId = pathname.replace('/api/admin/products/', '').trim();
      try {
        const existing = await db.queryOne(`
          SELECT p.*, c.name as category_name, c.slug as category_slug
          FROM products p LEFT JOIN categories c ON p.category_id = c.id
          WHERE p.id = ?
        `, [productId]);
        if (!existing) return sendJson(res, 404, { success: false, error: 'Product not found.' });

        const data = await parseRequestBody(req);
        const finalName = data.name !== undefined ? String(data.name).trim() : existing.name;
        if (!finalName) return sendJson(res, 400, { success: false, error: 'Product Name cannot be empty.' });

        const reqCategoryId = data.category_id !== undefined ? String(data.category_id).trim() : existing.category_id;
        const category = await db.queryOne('SELECT * FROM categories WHERE id = ? OR slug = ?', [reqCategoryId, reqCategoryId]);
        if (!category) return sendJson(res, 400, { success: false, error: 'Invalid category.' });

        const slug = data.slug !== undefined ? await makeUniqueSlug(data.slug || finalName, productId) : existing.slug;
        const brand = data.brand !== undefined
          ? (String(data.brand || '').trim().slice(0, 120) || null)
          : (existing.brand || null);
        const price = data.price !== undefined ? Math.max(0, Number(data.price) || 0) : (Number(existing.price) || 0);
        const shortDesc = data.short_description !== undefined ? String(data.short_description).trim() : existing.short_description;
        const fullDesc = data.full_description !== undefined ? String(data.full_description).trim() : existing.full_description;
        const featured = data.featured !== undefined ? (data.featured === 0 || data.featured === false || data.featured === '0' ? 0 : 1) : existing.featured;
        const status = data.status === 'draft' ? 'draft' : (data.status === 'published' ? 'published' : existing.status);

        const featuresArr = data.features !== undefined
          ? (Array.isArray(data.features) ? data.features.filter(Boolean) : String(data.features).split('\n').map(s => s.trim()).filter(Boolean))
          : parseJsonSafe(existing.features, []);
        const variantsArr = data.variants !== undefined
          ? (Array.isArray(data.variants) ? data.variants.filter(Boolean) : String(data.variants).split(',').map(s => s.trim()).filter(Boolean))
          : parseJsonSafe(existing.variants, []);
        const specsObj = data.specifications !== undefined
          ? (typeof data.specifications === 'object' && data.specifications !== null ? data.specifications : parseJsonSafe(data.specifications, {}))
          : parseJsonSafe(existing.specifications, {});

        const existingGallery = parseJsonSafe(existing.gallery, [existing.image]);
        const keptGallery = Array.isArray(data.existingGallery) ? data.existingGallery : existingGallery;

        let newMainImage = existing.image;
        const hasNewMainUpload = Boolean(data.imageUpload && typeof data.imageUpload === 'string');
        const hasPreUploadedMain = Boolean(data.imagePreUploaded && data.image && typeof data.image === 'string');

        if (hasNewMainUpload || hasPreUploadedMain) {
          const oldMainDisk = resolveWebToDisk(WRITABLE_IMG_BASE, existing.image);
          if (hasNewMainUpload) {
            const savedMain = saveProductUploadedImage({
              baseDir: WRITABLE_IMG_BASE,
              categoryName: category.name,
              productName: finalName,
              dataUrlOrBase64: data.imageUpload,
              index: 0,
              avoidStaticDir: AVOID_STATIC_DIR,
              returnMeta: true
            });
            await persistMediaAsset(savedMain.webPath, savedMain.buffer, savedMain.mime);
            newMainImage = savedMain.webPath;
          } else {
            newMainImage = String(data.image).trim();
            await hydrateMediaToDisk([newMainImage]);
          }
          const newMainDisk = resolveWebToDisk(WRITABLE_IMG_BASE, newMainImage);
          if (
            oldMainDisk && newMainDisk &&
            path.resolve(oldMainDisk) !== path.resolve(newMainDisk) &&
            isManagedProductImg(existing.image)
          ) {
            if (fs.existsSync(oldMainDisk)) {
              try { fs.unlinkSync(oldMainDisk); } catch (_) { }
            }
            await removeMediaAssets([existing.image]);
          }
        }

        const preGalPaths = Array.isArray(data.uploadedGalleryPaths) ? data.uploadedGalleryPaths : [];
        await hydrateMediaToDisk([existing.image, ...keptGallery, ...preGalPaths]);

        const synced = syncProductImages({
          baseDir: WRITABLE_IMG_BASE,
          targetCategoryName: category.name,
          targetProductName: finalName,
          currentImage: (hasNewMainUpload || hasPreUploadedMain) ? newMainImage : existing.image,
          currentGallery: keptGallery,
          skipMainSync: hasNewMainUpload || hasPreUploadedMain
        });
        await syncMovedMediaAssets(synced.movedAssets);

        const finalMainImage = synced.image || newMainImage;
        const finalGallery = synced.gallery.length ? [...synced.gallery] : [finalMainImage];

        preGalPaths.forEach(gp => {
          if (gp && typeof gp === 'string' && !finalGallery.includes(gp.trim())) {
            finalGallery.push(gp.trim());
          }
        });

        if (Array.isArray(data.galleryUploads)) {
          for (const b64 of data.galleryUploads) {
            if (b64 && typeof b64 === 'string') {
              const savedGal = saveProductUploadedImage({
                baseDir: WRITABLE_IMG_BASE,
                categoryName: category.name,
                productName: finalName,
                dataUrlOrBase64: b64,
                index: finalGallery.length,
                avoidStaticDir: AVOID_STATIC_DIR,
                returnMeta: true
              });
              await persistMediaAsset(savedGal.webPath, savedGal.buffer, savedGal.mime);
              if (!finalGallery.includes(savedGal.webPath)) {
                finalGallery.push(savedGal.webPath);
              }
            }
          }
        }

        const droppedPaths = existingGallery.filter(p => p && !finalGallery.includes(p));
        if (droppedPaths.length) {
          droppedPaths.filter(isManagedProductImg).forEach(dp => {
            const dDisk = resolveWebToDisk(WRITABLE_IMG_BASE, dp);
            if (dDisk && fs.existsSync(dDisk)) {
              try { fs.unlinkSync(dDisk); } catch (_) { }
            }
          });
          await removeMediaAssets(droppedPaths);
        }

        const seoTitle = data.seo_title !== undefined ? String(data.seo_title).trim() : (existing.seo_title || `${finalName} | ${category.name}`);
        const seoDescription = data.seo_description !== undefined ? String(data.seo_description).trim() : (existing.seo_description || shortDesc);
        const seoKeywords = data.seo_keywords !== undefined ? String(data.seo_keywords).trim() : (existing.seo_keywords || '');
        const imageAlt = data.image_alt !== undefined ? String(data.image_alt).trim() : (existing.image_alt || finalName);
        const canonicalUrl = data.canonical_url !== undefined ? String(data.canonical_url).trim() : `/${category.slug}/${slug}`;
        const ogTitle = data.og_title !== undefined ? String(data.og_title).trim() : (existing.og_title || seoTitle);
        const ogDescription = data.og_description !== undefined ? String(data.og_description).trim() : (existing.og_description || seoDescription);
        const robotsMeta = data.robots_meta !== undefined ? String(data.robots_meta).trim() : (existing.robots_meta || 'index, follow');

        await db.run(`
          UPDATE products SET
            name = ?, slug = ?, sku = NULL, brand = ?, price = ?, category_id = ?, subcategory_id = NULL,
            short_description = ?, full_description = ?, image = ?, gallery = ?,
            specifications = ?, features = ?, variants = ?, featured = ?, status = ?,
            seo_title = ?, seo_description = ?, seo_keywords = ?, image_alt = ?,
            canonical_url = ?, og_title = ?, og_description = ?, robots_meta = ?,
            updated_at = datetime('now')
          WHERE id = ?
        `, [
          finalName, slug, brand, price, category.id,
          shortDesc, fullDesc, finalMainImage, JSON.stringify(finalGallery),
          JSON.stringify(specsObj), JSON.stringify(featuresArr), JSON.stringify(variantsArr), featured, status,
          seoTitle, seoDescription, seoKeywords, imageAlt, canonicalUrl, ogTitle, ogDescription, robotsMeta,
          productId
        ]);

        const updated = stripPublicSkuFields(await db.queryOne(`
          SELECT p.*, c.name as category_name, c.slug as category_slug
          FROM products p LEFT JOIN categories c ON p.category_id = c.id WHERE p.id = ?
        `, [productId]));

        await recordAuditLog({ actor: admin.username, action: 'admin_product_updated', target: productId, details: finalName, req });
        return sendJson(res, 200, { success: true, message: 'Product updated cleanly.', product: updated });
      } catch (err) {
        return sendJson(res, 400, { success: false, error: err.message });
      }
    }

    if (pathname.startsWith('/api/admin/products/') && req.method === 'DELETE') {
      if (!enforceSameOriginAndJson(req, res)) return;
      const admin = await requireAdmin(req, res);
      if (!admin) return;
      const productId = pathname.replace('/api/admin/products/', '').trim();
      try {
        const existing = await db.queryOne(`
          SELECT p.*, c.name as category_name FROM products p LEFT JOIN categories c ON p.category_id = c.id WHERE p.id = ?
        `, [productId]);
        if (!existing) return sendJson(res, 404, { success: false, error: 'Product not found.' });

        const oldGallery = parseJsonSafe(existing.gallery, []);
        await db.run('DELETE FROM products WHERE id = ?', [productId]);
        deleteProductImages({
          baseDir: WRITABLE_IMG_BASE,
          categoryName: existing.category_name || 'Cookware',
          productName: existing.name,
          image: existing.image,
          gallery: oldGallery
        });
        await removeMediaAssets([existing.image, ...oldGallery]);
        await recordAuditLog({ actor: admin.username, action: 'admin_product_deleted', target: productId, details: existing.name, req });

        return sendJson(res, 200, { success: true, message: `Product "${existing.name}" deleted cleanly.` });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    // ADMIN SEO ROUTES
    if (pathname === '/api/admin/seo' && isGetOrHead) {
      const admin = await requireAdmin(req, res);
      if (!admin) return;
      try {
        const pages = await db.queryAll('SELECT * FROM page_seo ORDER BY rowid ASC');
        const categories = await db.queryAll('SELECT id, name, slug, description, image, seo_title, seo_description, seo_keywords FROM categories ORDER BY order_num ASC');
        return sendJson(res, 200, { success: true, pages, categories });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (pathname.startsWith('/api/admin/seo/page/') && req.method === 'PUT') {
      if (!enforceSameOriginAndJson(req, res)) return;
      const admin = await requireAdmin(req, res);
      if (!admin) return;
      const pageKey = pathname.replace('/api/admin/seo/page/', '').trim();
      try {
        const existing = await db.queryOne('SELECT * FROM page_seo WHERE page_key = ?', [pageKey]);
        if (!existing) return sendJson(res, 404, { success: false, error: 'SEO Page record not found.' });
        const data = await parseRequestBody(req);
        await db.run(`
          UPDATE page_seo SET
            seo_title = ?, seo_description = ?, seo_keywords = ?,
            og_title = ?, og_description = ?, canonical_url = ?, robots_meta = ?,
            updated_at = datetime('now')
          WHERE page_key = ?
        `, [
          data.seo_title !== undefined ? String(data.seo_title).trim() : existing.seo_title,
          data.seo_description !== undefined ? String(data.seo_description).trim() : existing.seo_description,
          data.seo_keywords !== undefined ? String(data.seo_keywords).trim() : existing.seo_keywords,
          data.og_title !== undefined ? String(data.og_title).trim() : existing.og_title,
          data.og_description !== undefined ? String(data.og_description).trim() : existing.og_description,
          data.canonical_url !== undefined ? String(data.canonical_url).trim() : existing.canonical_url,
          data.robots_meta !== undefined ? String(data.robots_meta).trim() : existing.robots_meta,
          pageKey
        ]);
        await recordAuditLog({ actor: admin.username, action: 'admin_seo_updated', target: pageKey, req });
        return sendJson(res, 200, { success: true, message: `SEO settings updated for ${existing.page_name}.` });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (pathname.startsWith('/api/admin/seo/category/') && req.method === 'PUT') {
      if (!enforceSameOriginAndJson(req, res)) return;
      const admin = await requireAdmin(req, res);
      if (!admin) return;
      const catId = pathname.replace('/api/admin/seo/category/', '').trim();
      try {
        const cat = await db.queryOne('SELECT * FROM categories WHERE id = ?', [catId]);
        if (!cat) return sendJson(res, 404, { success: false, error: 'Category not found.' });
        const data = await parseRequestBody(req);
        let newImage = cat.image;
        if (data.imageUpload && typeof data.imageUpload === 'string') {
          const savedCat = saveCategoryUploadedImage({
            baseDir: WRITABLE_IMG_BASE,
            categoryName: cat.name,
            dataUrlOrBase64: data.imageUpload,
            avoidStaticDir: AVOID_STATIC_DIR,
            returnMeta: true
          });
          await persistMediaAsset(savedCat.webPath, savedCat.buffer, savedCat.mime);
          newImage = savedCat.webPath;
        } else if (data.imagePreUploaded && data.image && typeof data.image === 'string') {
          newImage = String(data.image).trim();
        }
        await db.run(`
          UPDATE categories SET
            description = ?, image = ?, seo_title = ?, seo_description = ?, seo_keywords = ?,
            updated_at = datetime('now')
          WHERE id = ?
        `, [
          data.description !== undefined ? String(data.description).trim() : cat.description,
          newImage,
          data.seo_title !== undefined ? String(data.seo_title).trim() : cat.seo_title,
          data.seo_description !== undefined ? String(data.seo_description).trim() : cat.seo_description,
          data.seo_keywords !== undefined ? String(data.seo_keywords).trim() : cat.seo_keywords,
          catId
        ]);
        await recordAuditLog({ actor: admin.username, action: 'admin_category_seo_updated', target: catId, details: cat.name, req });
        return sendJson(res, 200, { success: true, message: `Updated category & SEO for ${cat.name}.` });
      } catch (err) {
        return sendJson(res, 400, { success: false, error: err.message });
      }
    }

    // ADMIN LEAD MANAGEMENT (Enquiries & Quotes PATCH / DELETE)
    if (pathname.startsWith('/api/admin/enquiries/')) {
      if (!enforceSameOriginAndJson(req, res)) return;
      const admin = await requireAdmin(req, res);
      if (!admin) return;
      const enqId = pathname.replace('/api/admin/enquiries/', '').trim();
      try {
        if (req.method === 'PATCH') {
          const data = await parseRequestBody(req);
          await db.run(
            "UPDATE enquiries SET status = COALESCE(?, status), admin_notes = COALESCE(?, admin_notes), updated_at = datetime('now') WHERE id = ?",
            [data.status || null, data.admin_notes !== undefined ? String(data.admin_notes) : null, enqId]
          );
          await recordAuditLog({ actor: admin.username, action: 'admin_enquiry_updated', target: enqId, details: `status=${data.status || 'unchanged'}`, req });
          return sendJson(res, 200, { success: true, message: 'Enquiry updated.' });
        }
        if (req.method === 'DELETE') {
          await db.run('DELETE FROM enquiries WHERE id = ?', [enqId]);
          await recordAuditLog({ actor: admin.username, action: 'admin_enquiry_deleted', target: enqId, req });
          return sendJson(res, 200, { success: true, message: 'Enquiry deleted.' });
        }
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (pathname.startsWith('/api/admin/quotes/')) {
      if (!enforceSameOriginAndJson(req, res)) return;
      const admin = await requireAdmin(req, res);
      if (!admin) return;
      const quoteId = pathname.replace('/api/admin/quotes/', '').trim();
      try {
        if (req.method === 'PATCH') {
          const data = await parseRequestBody(req);
          await db.run(
            "UPDATE quotes SET status = COALESCE(?, status), admin_notes = COALESCE(?, admin_notes), updated_at = datetime('now') WHERE id = ?",
            [data.status || null, data.admin_notes !== undefined ? String(data.admin_notes) : null, quoteId]
          );
          await recordAuditLog({ actor: admin.username, action: 'admin_quote_updated', target: quoteId, details: `status=${data.status || 'unchanged'}`, req });
          return sendJson(res, 200, { success: true, message: 'Quotation updated.' });
        }
        if (req.method === 'DELETE') {
          await db.run('DELETE FROM quotes WHERE id = ?', [quoteId]);
          await recordAuditLog({ actor: admin.username, action: 'admin_quote_deleted', target: quoteId, req });
          return sendJson(res, 200, { success: true, message: 'Quotation deleted.' });
        }
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    // PUBLIC READ & LEAD SUBMISSION ENDPOINTS
    if (pathname === '/api/config' && isGetOrHead) {
      try {
        const rows = await db.queryAll('SELECT key, value FROM settings');
        const config = {};
        rows.forEach(r => { if (r.key !== 'schema_version') config[r.key] = r.value; });
        return sendJson(res, 200, { success: true, config });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (pathname === '/api/categories' && isGetOrHead) {
      try {
        const categories = await db.queryAll(`
          SELECT c.*, COUNT(p.id) as product_count
          FROM categories c
          LEFT JOIN products p ON p.category_id = c.id AND p.status = 'published'
          GROUP BY c.id
          ORDER BY c.order_num ASC
        `);
        return sendJson(res, 200, { success: true, count: categories.length, categories });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (pathname.startsWith('/api/categories/') && isGetOrHead) {
      const catSlug = pathname.replace('/api/categories/', '').split('/').filter(Boolean)[0] || '';
      try {
        const [catRes, prodsRes] = await db.execBatch([
          { sql: 'SELECT * FROM categories WHERE slug = ? OR id = ?', params: [catSlug, catSlug], expectRows: true },
          {
            sql: `
              SELECT p.*, c.name as category_name, c.slug as category_slug
              FROM products p
              JOIN categories c ON p.category_id = c.id
              WHERE (c.slug = ? OR c.id = ?) AND p.status = 'published'
              ORDER BY p.featured DESC, p.created_at DESC
            `,
            params: [catSlug, catSlug],
            expectRows: true
          }
        ]);
        const category = catRes?.rows?.[0];
        if (!category) return sendJson(res, 404, { success: false, error: 'Category not found' });

        return sendJson(res, 200, { success: true, category, products: (prodsRes?.rows || []).map(stripPublicSkuFields) });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (pathname === '/api/products' && isGetOrHead) {
      try {
        let sql = `
          SELECT p.*, c.name as category_name, c.slug as category_slug
          FROM products p
          LEFT JOIN categories c ON p.category_id = c.id
          WHERE p.status = 'published'
        `;
        const params = [];
        if (query.category) {
          sql += ` AND (p.category_id = ? OR c.slug = ?)`;
          params.push(query.category, query.category);
        }
        if (query.featured) {
          sql += ` AND p.featured = 1`;
        }
        if (query.search) {
          sql += ` AND (p.name LIKE ? OR p.brand LIKE ? OR p.short_description LIKE ? OR c.name LIKE ?)`;
          const term = `%${query.search.trim()}%`;
          params.push(term, term, term, term);
        }
        sql += ` ORDER BY p.featured DESC, p.created_at DESC`;

        const rows = await db.queryAll(sql, params);
        return sendJson(res, 200, { success: true, count: rows.length, products: rows.map(stripPublicSkuFields) });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (pathname.startsWith('/api/products/') && isGetOrHead) {
      const rest = pathname.replace('/api/products/', '').split('/').filter(Boolean);
      const slug = rest.length >= 2 ? rest[1] : (rest[0] || '');
      const catFilter = rest.length >= 2 ? rest[0] : null;
      try {
        const productSql = catFilter
          ? `SELECT p.*, c.name as category_name, c.slug as category_slug
             FROM products p LEFT JOIN categories c ON p.category_id = c.id
             WHERE (p.slug = ? OR p.id = ?) AND (c.slug = ? OR c.id = ?)`
          : `SELECT p.*, c.name as category_name, c.slug as category_slug
             FROM products p LEFT JOIN categories c ON p.category_id = c.id
             WHERE p.slug = ? OR p.id = ?`;
        const productParams = catFilter ? [slug, slug, catFilter, catFilter] : [slug, slug];

        const relatedSql = catFilter
          ? `SELECT p.id, p.name, p.slug, p.brand, p.price, p.image, p.image_alt, p.short_description, p.features, p.variants,
                    c.name as category_name, c.slug as category_slug
             FROM products p
             JOIN categories c ON p.category_id = c.id
             WHERE (c.slug = ? OR c.id = ?) AND p.slug != ? AND p.id != ? AND p.status = 'published'
             LIMIT 4`
          : `SELECT p.id, p.name, p.slug, p.brand, p.price, p.image, p.image_alt, p.short_description, p.features, p.variants,
                    c.name as category_name, c.slug as category_slug
             FROM products p
             LEFT JOIN categories c ON p.category_id = c.id
             WHERE p.category_id = (SELECT category_id FROM products WHERE slug = ? OR id = ? LIMIT 1)
               AND p.slug != ? AND p.id != ? AND p.status = 'published'
             LIMIT 4`;
        const relatedParams = catFilter ? [catFilter, catFilter, slug, slug] : [slug, slug, slug, slug];

        const [prodRes, relRes] = await db.execBatch([
          { sql: productSql, params: productParams, expectRows: true },
          { sql: relatedSql, params: relatedParams, expectRows: true }
        ]);
        const product = prodRes?.rows?.[0];

        if (!product) {
          return sendJson(res, 404, { success: false, error: 'Product not found' });
        }
        const relatedRows = relRes?.rows || [];

        const cleanProduct = stripPublicSkuFields({
          ...product,
          gallery: parseJsonSafe(product.gallery, [product.image]),
          specifications: parseJsonSafe(product.specifications, {}),
          features: parseJsonSafe(product.features, []),
          variants: parseJsonSafe(product.variants, [])
        });

        return sendJson(res, 200, {
          success: true,
          product: cleanProduct,
          related: relatedRows.map(stripPublicSkuFields)
        });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (pathname === '/api/stores' && isGetOrHead) {
      try {
        const stores = await db.queryAll('SELECT * FROM stores ORDER BY order_num ASC');
        return sendJson(res, 200, { success: true, count: stores.length, stores });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (pathname === '/api/blogs' && isGetOrHead) {
      try {
        let sql = "SELECT * FROM blogs WHERE status = 'published'";
        const params = [];
        if (query.category) {
          const meta = findBlogCategoryMeta(query.category);
          sql += ' AND LOWER(category) = ?';
          params.push((meta ? meta.name : String(query.category)).toLowerCase());
        }
        if (query.search) {
          const term = `%${String(query.search).trim()}%`;
          sql += ' AND (title LIKE ? OR excerpt LIKE ? OR category LIKE ?)';
          params.push(term, term, term);
        }
        sql += ' ORDER BY featured DESC, published_at DESC, created_at DESC';
        const blogs = await db.queryAll(sql, params);
        return sendJson(res, 200, { success: true, count: blogs.length, blogs, categories: BLOG_CATEGORIES });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (pathname.startsWith('/api/blogs/') && isGetOrHead) {
      const slug = decodeURIComponent(pathname.replace('/api/blogs/', '').trim());
      try {
        const blog = await db.queryOne("SELECT * FROM blogs WHERE (slug = ? OR id = ?) AND status = 'published'", [slug, slug]);
        if (!blog) return sendJson(res, 404, { success: false, error: 'Blog article not found' });

        const catMeta = findBlogCategoryMeta(blog.category);
        const relCatIds = catMeta?.relatedCategoryIds || ['triply-cookware', 'cookware', 'stainless-steel-combo-sets', 'electrical-appliances'];
        const placeholders = relCatIds.map(() => '?').join(',');

        const [relatedBlogs, relatedProdsRaw] = await Promise.all([
          db.queryAll(
            "SELECT * FROM blogs WHERE id != ? AND status = 'published' ORDER BY CASE WHEN LOWER(category) = LOWER(?) THEN 0 ELSE 1 END, featured DESC, published_at DESC, created_at DESC LIMIT 3",
            [blog.id, blog.category]
          ),
          db.queryAll(
            `SELECT p.*, c.name as category_name, c.slug as category_slug
             FROM products p
             LEFT JOIN categories c ON p.category_id = c.id
             WHERE p.status = 'published' AND LOWER(p.name) != 'test'
             ORDER BY CASE WHEN p.category_id IN (${placeholders}) THEN 0 ELSE 1 END, p.featured DESC, p.created_at DESC
             LIMIT 4`,
            relCatIds
          )
        ]);

        return sendJson(res, 200, {
          success: true,
          blog,
          categories: BLOG_CATEGORIES,
          related: relatedBlogs,
          relatedProducts: relatedProdsRaw.map(stripPublicSkuFields)
        });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    // CUSTOMER ENQUIRIES
    if ((pathname === '/api/enquiries' || pathname === '/api/contact') && req.method === 'POST') {
      try {
        const ip = getClientIp(req);
        const rl = await checkRateLimit(`lead:${ip}`, 15, 15 * 60 * 1000);
        if (!rl.allowed) {
          return sendJson(
            res,
            429,
            { success: false, error: 'Too many requests submitted. Please try again in a few minutes.' },
            { 'Retry-After': String(rl.retryAfterSec) }
          );
        }

        const data = await parseRequestBody(req);
        if (data._hp && String(data._hp).trim()) {
          return sendJson(res, 400, { success: false, error: 'Invalid submission.' });
        }
        const { name, phone, email, subject, message, enquiryType, categoryId, productId, city, sourceUrl, consentAccepted, privacyVersion } = data;
        if (!name || !phone || !message) {
          return sendJson(res, 400, {
            success: false,
            error: 'Full Name, Phone Number, and Message / Requirement are required.'
          });
        }
        if (!consentAccepted) {
          return sendJson(res, 400, {
            success: false,
            error: 'Please accept the Privacy Policy before submitting your enquiry.'
          });
        }
        const referenceId = 'KT-ENQ-' + Date.now().toString(36).toUpperCase() + '-' + Math.floor(100 + Math.random() * 900);
        await db.run(`
          INSERT INTO enquiries (
            reference_id, name, phone, email, city, enquiry_type,
            category_id, product_id, subject, message, source_url,
            consent_accepted, consent_timestamp, privacy_version, status, updated_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, datetime('now'), ?, 'new', datetime('now'))
        `, [
          referenceId,
          String(name).trim().slice(0, 160),
          String(phone).trim().slice(0, 40),
          email ? String(email).trim().slice(0, 160) : null,
          city ? String(city).trim().slice(0, 120) : null,
          enquiryType ? String(enquiryType).trim().slice(0, 80) : 'Product Enquiry',
          categoryId ? String(categoryId).trim().slice(0, 80) : null,
          productId ? String(productId).trim().slice(0, 200) : null,
          subject ? String(subject).trim().slice(0, 250) : 'Website Product Enquiry',
          String(message).trim().slice(0, 4000),
          sourceUrl ? String(sourceUrl).trim().slice(0, 500) : null,
          privacyVersion ? String(privacyVersion).trim().slice(0, 32) : '2026-12-v2'
        ]);

        const notify = await sendLeadNotification({
          subject: `[KTECH Enquiry ${referenceId}] ${subject || enquiryType || 'New Enquiry'} - ${String(name).trim()}`,
          replyTo: email ? String(email).trim() : null,
          payload: { type: 'enquiry', referenceId, name, phone, email, city, enquiryType, subject, message },
          html: `
            <h2>New Customer Enquiry (${escapeHtml(referenceId)})</h2>
            <p><strong>Name:</strong> ${escapeHtml(name)}<br>
            <strong>Phone:</strong> ${escapeHtml(phone)}<br>
            <strong>Email:</strong> ${escapeHtml(email || '-')}<br>
            <strong>City:</strong> ${escapeHtml(city || '-')}<br>
            <strong>Type:</strong> ${escapeHtml(enquiryType || 'Product Enquiry')}<br>
            <strong>Subject / Product:</strong> ${escapeHtml(subject || '-')}</p>
            <p><strong>Message:</strong><br>${escapeHtml(message).replace(/\n/g, '<br>')}</p>
          `
        });

        return sendJson(res, 201, {
          success: true,
          message: 'Thank you! Your enquiry has been received successfully. Our sales team will connect with you within 24 hours.',
          referenceId,
          dbMode: db.mode,
          emailSent: notify.emailSent,
          whatsappUrl: `https://wa.me/917708878603?text=${encodeURIComponent(`Hello KTECH, I submitted enquiry ref ${referenceId} regarding: ${subject || 'Product Catalogue'} (Name: ${String(name).trim()}, Phone: ${String(phone).trim()})`)}`
        });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: 'Database error saving enquiry: ' + err.message });
      }
    }

    if (pathname === '/api/enquiries' && isGetOrHead) {
      const admin = await requireAdmin(req, res);
      if (!admin) return;
      try {
        const enquiries = await db.queryAll('SELECT * FROM enquiries ORDER BY created_at DESC');
        return sendJson(res, 200, { success: true, count: enquiries.length, enquiries });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    // CUSTOMER QUOTATION REQUESTS
    if (pathname === '/api/quotes' && req.method === 'POST') {
      try {
        const ip = getClientIp(req);
        const rl = await checkRateLimit(`lead:${ip}`, 15, 15 * 60 * 1000);
        if (!rl.allowed) {
          return sendJson(
            res,
            429,
            { success: false, error: 'Too many requests submitted. Please try again in a few minutes.' },
            { 'Retry-After': String(rl.retryAfterSec) }
          );
        }

        const data = await parseRequestBody(req);
        if (data._hp && String(data._hp).trim()) {
          return sendJson(res, 400, { success: false, error: 'Invalid submission.' });
        }
        const {
          customerName, companyName, phone, email, customerType,
          categoryId, productId, product, items, quantity, budgetRange, deliveryLocation,
          requiredDate, customizationNotes, consentAccepted, privacyVersion
        } = data;

        if (!customerName || !phone) {
          return sendJson(res, 400, { success: false, error: 'Full Name and Phone Number are required to request a quote.' });
        }
        if (!consentAccepted) {
          return sendJson(res, 400, { success: false, error: 'Please accept the Privacy Policy before submitting your quote request.' });
        }

        const cleanItems = Array.isArray(items) ? items : [];
        const resolvedProduct = productId || product || (cleanItems.length ? cleanItems.map(i => `${i.name}${i.variant ? ' (' + i.variant + ')' : ''} x ${i.qty || 1}`).join(' | ') : null);
        const referenceId = 'KT-QUO-' + Date.now().toString(36).toUpperCase() + '-' + Math.floor(100 + Math.random() * 900);

        await db.run(`
          INSERT INTO quotes (
            reference_id, customer_name, company_name, phone, email,
            customer_type, category_id, product_id, product_items_json, quantity, budget_range,
            delivery_location, required_date, customization_notes,
            consent_accepted, consent_timestamp, privacy_version, status, updated_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, datetime('now'), ?, 'new', datetime('now'))
        `, [
          referenceId,
          String(customerName).trim().slice(0, 160),
          companyName ? String(companyName).trim().slice(0, 160) : null,
          String(phone).trim().slice(0, 40),
          email ? String(email).trim().slice(0, 160) : null,
          customerType ? String(customerType).trim().slice(0, 80) : 'Corporate',
          categoryId ? String(categoryId).trim().slice(0, 80) : null,
          resolvedProduct ? String(resolvedProduct).trim().slice(0, 500) : null,
          cleanItems.length ? JSON.stringify(cleanItems).slice(0, 8000) : null,
          quantity ? String(quantity).trim().slice(0, 120) : 'Standard Bulk',
          budgetRange ? String(budgetRange).trim().slice(0, 120) : null,
          deliveryLocation ? String(deliveryLocation).trim().slice(0, 160) : null,
          requiredDate ? String(requiredDate).trim().slice(0, 40) : null,
          customizationNotes ? String(customizationNotes).trim().slice(0, 4000) : null,
          privacyVersion ? String(privacyVersion).trim().slice(0, 32) : '2026-12-v2'
        ]);

        const notify = await sendLeadNotification({
          subject: `[KTECH Quote ${referenceId}] ${String(customerName).trim()} (${quantity || 'Bulk'})`,
          replyTo: email ? String(email).trim() : null,
          payload: { type: 'quote', referenceId, customerName, companyName, phone, email, customerType, resolvedProduct, items: cleanItems, quantity, deliveryLocation, customizationNotes },
          html: `
            <h2>New Quotation Request (${escapeHtml(referenceId)})</h2>
            <p><strong>Customer:</strong> ${escapeHtml(customerName)}<br>
            <strong>Company:</strong> ${escapeHtml(companyName || '-')}<br>
            <strong>Type:</strong> ${escapeHtml(customerType || 'Corporate')}<br>
            <strong>Phone:</strong> ${escapeHtml(phone)}<br>
            <strong>Email:</strong> ${escapeHtml(email || '-')}<br>
            <strong>Quantity:</strong> ${escapeHtml(quantity || 'Standard')}<br>
            <strong>Delivery Location:</strong> ${escapeHtml(deliveryLocation || '-')}</p>
            <p><strong>Products Quoted:</strong><br>${escapeHtml(resolvedProduct || '-')}</p>
            <p><strong>Notes:</strong><br>${escapeHtml(customizationNotes || '-').replace(/\n/g, '<br>')}</p>
          `
        });

        return sendJson(res, 201, {
          success: true,
          message: 'Quotation request submitted successfully! Our B2B commercial desk will prepare your quotation within 24 hours.',
          referenceId,
          dbMode: db.mode,
          emailSent: notify.emailSent,
          whatsappUrl: `https://wa.me/917708878603?text=${encodeURIComponent(`Hello KTECH, I submitted quotation request ref ${referenceId} for ${resolvedProduct || 'products'} (Qty: ${quantity || 'Bulk'}, Name: ${String(customerName).trim()})`)}`
        });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: 'Database error saving quotation: ' + err.message });
      }
    }

    if (pathname === '/api/quotes' && isGetOrHead) {
      const admin = await requireAdmin(req, res);
      if (!admin) return;
      try {
        const quotes = await db.queryAll('SELECT * FROM quotes ORDER BY created_at DESC');
        return sendJson(res, 200, { success: true, count: quotes.length, quotes });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    return sendJson(res, 404, { success: false, error: 'API endpoint not found' });
  }

  // ------------------------------------------
  // PUBLIC PAGE ROUTING & STATIC FILE SERVING
  // ------------------------------------------
  const ROUTE_MAP = {
    '/': '/index.html',
    '/home': '/index.html',
    '/categories': '/categories.html',
    '/products': '/products.html',
    '/about': '/about.html',
    '/about-us': '/about.html',
    '/bulk': '/bulk.html',
    '/bulk-solutions': '/bulk.html',
    '/stores': '/stores.html',
    '/our-stores': '/stores.html',
    '/blogs': '/blogs.html',
    '/contact': '/contact.html',
    '/contact-us': '/contact.html',
    '/request-quote': '/quote.html',
    '/quote': '/quote.html',
    '/enquire': '/enquire.html',
    '/privacy-policy': '/privacy.html',
    '/privacy': '/privacy.html',
    '/terms-of-use': '/terms.html',
    '/terms': '/terms.html',
    '/admin': '/admin.html'
  };

  if (ROUTE_MAP[pathname]) {
    pathname = ROUTE_MAP[pathname];
  } else if (pathname.startsWith('/products/') && !path.extname(pathname)) {
    pathname = '/product-detail.html';
  } else if (pathname.startsWith('/categories/') && !path.extname(pathname)) {
    // Strip stale subcategory paths if any, serve Category Page cleanly
    const parts = pathname.replace('/categories/', '').split('/').filter(Boolean);
    if (parts.length === 1) {
      pathname = '/categories.html';
    }
  } else if (pathname.startsWith('/blogs/') && !path.extname(pathname)) {
    pathname = '/blogs.html';
  } else if (!path.extname(pathname)) {
    // Clean /CATEGORY_NAME/PRODUCT_NAME route matching
    const matchedProd = await findProductForUrlPath(pathname);
    if (matchedProd) {
      pathname = '/product-detail.html';
    }
  }

  const safePath = path.normalize(decodeURIComponent(pathname)).replace(/^(\.\.[\/\\])+/, '');
  let filePath = path.join(BASE_DIR, safePath);

  if (!filePath.startsWith(BASE_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('403 Forbidden');
    return;
  }

  if (!fs.existsSync(filePath) && WRITABLE_IMG_BASE !== BASE_DIR) {
    const tmpCandidate = path.join(WRITABLE_IMG_BASE, safePath);
    if (tmpCandidate.startsWith(WRITABLE_IMG_BASE) && fs.existsSync(tmpCandidate)) {
      filePath = tmpCandidate;
    }
  }

  fs.stat(filePath, async (err, stats) => {
    if (err || !stats.isFile()) {
      if (pathname.startsWith('/Images/')) {
        try {
          const decodedWebPath = '/' + safePath.replace(/\\/g, '/').replace(/^\/+/, '');
          const mediaRow = await db.queryOne(
            'SELECT mime_type, data_base64 FROM media_assets WHERE web_path = ?',
            [decodedWebPath]
          );
          if (mediaRow && mediaRow.data_base64) {
            const buf = Buffer.from(mediaRow.data_base64, 'base64');
            try {
              const cacheDisk = resolveWebToDisk(WRITABLE_IMG_BASE, decodedWebPath);
              if (cacheDisk) {
                fs.mkdirSync(path.dirname(cacheDisk), { recursive: true });
                fs.writeFileSync(cacheDisk, buf);
              }
            } catch (_) { }
            res.writeHead(200, {
              'Content-Type': mediaRow.mime_type || 'image/jpeg',
              'Content-Length': buf.length,
              'Cache-Control': 'public, max-age=86400'
            });
            res.end(buf);
            return;
          }
        } catch (mediaErr) {
          console.warn('Media lookup warning:', mediaErr.message);
        }
      }

      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`
        <!doctype html>
        <html lang="en">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width,initial-scale=1">
          <title>404 - Page Not Found | KTECH Home Appliances</title>
          <link rel="stylesheet" href="/styles.css?v=52">
          <style>
            .error-box { max-width: 600px; margin: 90px auto; text-align: center; padding: 40px 24px; background: #fff; border-radius: 24px; border: 1px solid var(--color-border); box-shadow: var(--shadow-card); }
            .error-code { font-family: 'Playfair Display', Georgia, serif; font-size: 72px; color: var(--color-primary); margin: 0; line-height: 1; }
            .error-box p { margin: 15px 0 25px; color: var(--color-muted); }
          </style>
        </head>
        <body class="section-waves">
          <div class="container">
            <div class="error-box">
              <h1 class="error-code">404</h1>
              <h2>Page Not Found</h2>
              <p>The page <code>${escapeHtml(pathname)}</code> could not be found or may have been moved.</p>
              <div style="display:flex; gap:12px; justify-content:center; flex-wrap:wrap;">
                <a href="/" class="btn btn-primary">Return to Homepage ↗</a>
                <a href="/products" class="btn btn-outline">Explore Products ↗</a>
              </div>
            </div>
          </div>
        </body>
        </html>
      `);
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    if (ext === '.html') {
      fs.readFile(filePath, 'utf8', async (readErr, htmlRaw) => {
        if (readErr) {
          res.writeHead(500);
          res.end('Internal Error');
          return;
        }
        try {
          const injected = await injectSeoIntoHtml(htmlRaw, req, originalPathname);
          const buf = Buffer.from(injected, 'utf8');
          res.writeHead(200, {
            'Content-Type': contentType,
            'Content-Length': buf.length,
            'Cache-Control': 'no-cache, no-store, must-revalidate'
          });
          res.end(buf);
        } catch (seoErr) {
          res.writeHead(200, { 'Content-Type': contentType });
          res.end(htmlRaw);
        }
      });
      return;
    }

    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': stats.size,
      'Cache-Control': (ext === '.css' || ext === '.js') ? 'no-cache, no-store, must-revalidate' : 'public, max-age=86400'
    });

    const readStream = fs.createReadStream(filePath);
    readStream.pipe(res);
  });
});

if (require.main === module) {
  ensureReady().then(() => {
    server.listen(PORT, '0.0.0.0', () => {
      console.log('====================================================');
      console.log(` KTECH Home Appliances Web Server Running (${db.mode})!`);
      console.log(` Local URL:     http://localhost:${PORT}`);
      console.log(` Admin Portal:  http://localhost:${PORT}/admin`);
      console.log(` Sitemap XML:   http://localhost:${PORT}/sitemap.xml`);
      console.log('====================================================');
    });
  }).catch(err => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

module.exports = server;
