/**
 * KTECH Home Appliances - Web Server, Admin Portal API & Dynamic SEO Engine
 * Full-stack Node.js server powered by native SQLite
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
  syncProductImages,
  deleteProductImages,
  sanitizeFolderSegment,
  resolveWebToDisk
} = require('./image-helper');

const PORT = parseInt(process.env.PORT, 10) || 3000;
const BASE_DIR = __dirname;
const WRITABLE_IMG_BASE = (() => {
  try {
    if (!process.env.VERCEL) {
      fs.accessSync(BASE_DIR, fs.constants.W_OK);
      return BASE_DIR;
    }
  } catch (_) {}
  const tmpBase = '/tmp/ktech-storage';
  if (!fs.existsSync(tmpBase)) fs.mkdirSync(tmpBase, { recursive: true });
  return tmpBase;
})();
const AUTH_SECRET = process.env.KTECH_AUTH_SECRET || crypto.createHash('sha256').update(BASE_DIR + '-ktech-admin-secret-v1').digest('hex');

// Ensure database is populated on start
try {
  const catCount = db.prepare('SELECT COUNT(*) as count FROM categories').get();
  if (!catCount || catCount.count === 0) {
    seedDatabase();
  }
} catch (err) {
  console.warn('Seeding check warning:', err.message);
  seedDatabase();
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
        } catch (err) {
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

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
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

function makeUniqueSlug(baseSlug, excludeProductId = null) {
  let candidate = slugify(baseSlug);
  let counter = 2;
  while (true) {
    const existing = excludeProductId
      ? db.prepare('SELECT id FROM products WHERE slug = ? AND id != ?').get(candidate, excludeProductId)
      : db.prepare('SELECT id FROM products WHERE slug = ?').get(candidate);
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

function syncStaticApiFallbacks() {
  // All API routes read dynamically from SQLite via /api/index.js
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

function getAuthenticatedAdmin(req) {
  const cookies = parseCookies(req);
  if (cookies.ktech_admin_session) {
    const user = verifySessionToken(cookies.ktech_admin_session);
    if (user) return user;
  }
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) {
    const user = verifySessionToken(auth.slice(7).trim());
    if (user) return user;
  }
  return null;
}

function requireAdmin(req, res) {
  const admin = getAuthenticatedAdmin(req);
  if (!admin) {
    sendJson(res, 401, { success: false, error: 'Admin authentication required. Please log in.' });
    return null;
  }
  return admin;
}

// ==========================================
// SERVER-SIDE SEO HTML INJECTION ENGINE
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

function getSeoMetadataForRequest(reqPath, baseUrl) {
  const cleanPath = reqPath.split('?')[0];
  let seo = {
    title: 'KTECH Home Appliances | Quality Kitchen Solutions',
    description: 'Explore KTECH range of cookware, non-stick, mixer grinders, LPG gas stoves, and corporate bulk gifting.',
    keywords: 'ktech home appliances, kitchenware, cookware, mixer grinder, gas stove',
    robots: 'index, follow',
    canonical: `${baseUrl}${cleanPath === '/index.html' ? '/' : cleanPath}`,
    ogTitle: null,
    ogDescription: null,
    ogImage: `${baseUrl}/Images/Home/hero-showcase.png`,
    ogType: 'website',
    jsonLd: null
  };

  try {
    // 1. Dynamic Product Detail Page (/products/:slug)
    if (cleanPath.startsWith('/products/') && !path.extname(cleanPath)) {
      const slug = cleanPath.replace('/products/', '').split('/')[0];
      const p = db.prepare(`
        SELECT p.*, c.name as category_name, c.slug as category_slug
        FROM products p
        LEFT JOIN categories c ON p.category_id = c.id
        WHERE p.slug = ? OR p.id = ?
      `).get(slug, slug);

      if (p) {
        const imgUrl = `${baseUrl}${encodeWebPath(p.image)}`;
        const canonical = p.canonical_url
          ? (p.canonical_url.startsWith('http') ? p.canonical_url : `${baseUrl}${p.canonical_url}`)
          : `${baseUrl}/products/${p.slug}`;
        seo.title = p.seo_title || `${p.name} | KTECH Home Appliances`;
        seo.description = p.seo_description || p.short_description || seo.description;
        seo.keywords = p.seo_keywords || `${p.name}, ${p.category_name || 'kitchenware'}, ${p.sku || 'KTECH'}`;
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
            sku: p.sku || p.id,
            category: p.category_name || 'Kitchenware',
            brand: { '@type': 'Brand', name: 'KTECH Home Appliances' },
            url: canonical
          },
          {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${baseUrl}/` },
              { '@type': 'ListItem', position: 2, name: 'Products', item: `${baseUrl}/products` },
              ...(p.category_name ? [{ '@type': 'ListItem', position: 3, name: p.category_name, item: `${baseUrl}/categories/${p.category_slug}` }] : []),
              { '@type': 'ListItem', position: p.category_name ? 4 : 3, name: p.name, item: canonical }
            ]
          }
        ];
        return seo;
      }
    }

    // 2. Dynamic Category Page (/categories/:slug)
    if (cleanPath.startsWith('/categories/') && !path.extname(cleanPath)) {
      const parts = cleanPath.replace('/categories/', '').split('/').filter(Boolean);
      const catSlug = parts[0];
      const subSlug = parts[1];
      const c = db.prepare('SELECT * FROM categories WHERE slug = ? OR id = ?').get(catSlug, catSlug);
      if (c) {
        const canonical = `${baseUrl}/categories/${c.slug}${subSlug ? '/' + subSlug : ''}`;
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

    // 2b. Dynamic Blog Article Page (/blogs/:slug)
    if (cleanPath.startsWith('/blogs/') && !path.extname(cleanPath)) {
      const blogSlug = decodeURIComponent(cleanPath.replace('/blogs/', '').split('/')[0]);
      const b = db.prepare("SELECT * FROM blogs WHERE (slug = ? OR id = ?) AND status = 'published'").get(blogSlug, blogSlug);
      if (b) {
        const canonical = `${baseUrl}/blogs/${b.slug}`;
        seo.title = `${b.title} | KTECH Home Appliances`;
        seo.description = b.excerpt || seo.description;
        seo.keywords = `${b.category}, ${b.title}, ktech home appliances, kitchen guide`;
        seo.ogTitle = seo.title;
        seo.ogDescription = seo.description;
        seo.ogType = 'article';
        seo.ogImage = b.image ? `${baseUrl}${encodeWebPath(b.image)}` : seo.ogImage;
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
      const ps = db.prepare('SELECT * FROM page_seo WHERE page_key = ?').get(pageKey);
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

function injectSeoIntoHtml(htmlContent, req, originalPathname) {
  if (originalPathname === '/admin' || originalPathname === '/admin.html') {
    return htmlContent.replace('</head>', `  <meta name="robots" content="noindex, nofollow">\n</head>`);
  }

  const proto = req.headers['x-forwarded-proto'] || 'http';
  const host = req.headers.host || `localhost:${PORT}`;
  const baseUrl = `${proto}://${host}`;
  const seo = getSeoMetadataForRequest(originalPathname, baseUrl);

  let out = htmlContent;
  // Replace or insert <title>
  if (/<title>[\s\S]*?<\/title>/i.test(out)) {
    out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(seo.title)}</title>`);
  } else {
    out = out.replace('</head>', `  <title>${escapeHtml(seo.title)}</title>\n</head>`);
  }

  // Replace existing meta description to avoid duplicates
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
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const parsedUrl = url.parse(req.url, true);
  const originalPathname = parsedUrl.pathname || '/';
  let pathname = originalPathname;
  const query = parsedUrl.query;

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

      const pages = db.prepare("SELECT path, updated_at, robots_meta FROM page_seo").all();
      pages.forEach(pg => {
        if (pg.robots_meta && pg.robots_meta.includes('noindex')) return;
        urls.push({
          loc: `${base}${pg.path}`,
          lastmod: (pg.updated_at || new Date().toISOString()).slice(0, 10),
          priority: pg.path === '/' ? '1.0' : '0.8'
        });
      });

      const cats = db.prepare('SELECT slug, updated_at FROM categories ORDER BY order_num ASC').all();
      cats.forEach(c => {
        urls.push({
          loc: `${base}/categories/${c.slug}`,
          lastmod: (c.updated_at || new Date().toISOString()).slice(0, 10),
          priority: '0.8'
        });
      });

      const subs = db.prepare(`
        SELECT s.slug as sub_slug, c.slug as cat_slug, s.created_at
        FROM subcategories s JOIN categories c ON s.category_id = c.id
      `).all();
      subs.forEach(s => {
        urls.push({
          loc: `${base}/categories/${s.cat_slug}/${s.sub_slug}`,
          lastmod: (s.created_at || new Date().toISOString()).slice(0, 10),
          priority: '0.7'
        });
      });

      const prods = db.prepare("SELECT slug, updated_at, robots_meta FROM products WHERE status = 'published'").all();
      prods.forEach(p => {
        if (p.robots_meta && p.robots_meta.includes('noindex')) return;
        urls.push({
          loc: `${base}/products/${p.slug}`,
          lastmod: (p.updated_at || new Date().toISOString()).slice(0, 10),
          priority: '0.9'
        });
      });

      const publishedBlogs = db.prepare("SELECT slug, published_at, created_at FROM blogs WHERE status = 'published'").all();
      publishedBlogs.forEach(b => {
        urls.push({
          loc: `${base}/blogs/${b.slug}`,
          lastmod: (b.published_at || b.created_at || new Date().toISOString()).slice(0, 10),
          priority: '0.7'
        });
      });

      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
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
    // Health check
    if (pathname === '/api/health' && req.method === 'GET') {
      return sendJson(res, 200, {
        status: 'ok',
        app: 'KTECH Home Appliances',
        database: 'SQLite (node:sqlite)',
        port: PORT,
        time: new Date().toISOString()
      });
    }

    // ------------------------------------------
    // ADMIN AUTHENTICATION ROUTES
    // ------------------------------------------
    if (pathname === '/api/admin/login' && req.method === 'POST') {
      try {
        const body = await parseRequestBody(req);
        const username = String(body.username || '').trim();
        const password = String(body.password || '');

        if (!username || !password) {
          return sendJson(res, 400, { success: false, error: 'Login ID and Password are required.' });
        }

        const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
        if (!user || !db.verifyPassword(password, user.password_hash)) {
          return sendJson(res, 401, { success: false, error: 'Invalid Login ID or Password.' });
        }

        const token = createSessionToken(user);
        return sendJson(
          res,
          200,
          { success: true, user: { id: user.id, username: user.username, role: user.role } },
          {
            'Set-Cookie': `ktech_admin_session=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=86400`
          }
        );
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (pathname === '/api/admin/logout' && req.method === 'POST') {
      return sendJson(
        res,
        200,
        { success: true },
        { 'Set-Cookie': 'ktech_admin_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0' }
      );
    }

    if (pathname === '/api/admin/session' && req.method === 'GET') {
      const admin = getAuthenticatedAdmin(req);
      return sendJson(res, 200, {
        success: true,
        authenticated: Boolean(admin),
        user: admin ? { username: admin.username, role: admin.role } : null
      });
    }

    // ------------------------------------------
    // PROTECTED ADMIN CRUD & SEO ENDPOINTS
    // ------------------------------------------
    if (pathname === '/api/admin/products' && req.method === 'GET') {
      if (!requireAdmin(req, res)) return;
      try {
        const products = db.prepare(`
          SELECT p.*, c.name as category_name, c.slug as category_slug, s.name as subcategory_name, s.slug as subcategory_slug
          FROM products p
          LEFT JOIN categories c ON p.category_id = c.id
          LEFT JOIN subcategories s ON p.subcategory_id = s.id
          ORDER BY p.updated_at DESC, p.created_at DESC
        `).all();
        return sendJson(res, 200, { success: true, count: products.length, products });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    // ADD NEW PRODUCT (Admin can ONLY add under already listed categories)
    if (pathname === '/api/admin/products' && req.method === 'POST') {
      if (!requireAdmin(req, res)) return;
      try {
        const data = await parseRequestBody(req);
        const name = String(data.name || '').trim();
        const categoryId = String(data.category_id || '').trim();

        if (!name) {
          return sendJson(res, 400, { success: false, error: 'Product Name is required.' });
        }
        if (!categoryId) {
          return sendJson(res, 400, { success: false, error: 'Please select one of the existing listed categories.' });
        }

        // Strict validation: product must belong strictly to an already listed category
        const category = db.prepare('SELECT * FROM categories WHERE id = ? OR slug = ?').get(categoryId, categoryId);
        if (!category) {
          return sendJson(res, 400, {
            success: false,
            error: 'Invalid category. Products can only be added to existing listed categories.'
          });
        }

        let subcategoryId = data.subcategory_id ? String(data.subcategory_id).trim() : null;
        if (subcategoryId) {
          const sub = db.prepare('SELECT id FROM subcategories WHERE id = ? AND category_id = ?').get(subcategoryId, category.id);
          if (!sub) {
            return sendJson(res, 400, { success: false, error: 'Selected subcategory does not belong to the chosen category.' });
          }
        } else {
          subcategoryId = null;
        }

        const id = 'prod-' + Date.now().toString(36) + '-' + Math.floor(100 + Math.random() * 900);
        const slug = makeUniqueSlug(data.slug || name);
        const sku = data.sku ? String(data.sku).trim() : `KT-${slug.slice(0, 6).toUpperCase()}`;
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

        // Image placement inside Images/<Specific Category>/<Product Name>/<Product_name>.<ext>
        let mainImageWeb = '';
        if (data.imageUpload && typeof data.imageUpload === 'string') {
          mainImageWeb = saveProductUploadedImage({
            baseDir: WRITABLE_IMG_BASE,
            categoryName: category.name,
            productName: name,
            dataUrlOrBase64: data.imageUpload,
            index: 0
          });
        } else {
          // Use explicitly provided path or category cover image, synced directly into product folder named Product_name.ext
          const seedSource = (data.image && String(data.image).trim()) || category.image || '/Images/categories/Cookware.png';
          const sourceDisk = resolveWebToDisk(BASE_DIR, seedSource);
          if (WRITABLE_IMG_BASE !== BASE_DIR && sourceDisk && fs.existsSync(sourceDisk)) {
            const tmpCopy = resolveWebToDisk(WRITABLE_IMG_BASE, seedSource);
            fs.mkdirSync(path.dirname(tmpCopy), { recursive: true });
            fs.copyFileSync(sourceDisk, tmpCopy);
          }
          const synced = syncProductImages({
            baseDir: WRITABLE_IMG_BASE,
            targetCategoryName: category.name,
            targetProductName: name,
            currentImage: seedSource,
            currentGallery: [],
            skipMainSync: false
          });
          mainImageWeb = synced.image || category.image;
        }

        // Gallery uploads (optional secondary angles saved inside same product folder)
        const galleryArr = [mainImageWeb];
        if (Array.isArray(data.galleryUploads)) {
          data.galleryUploads.forEach((b64, idx) => {
            if (b64 && typeof b64 === 'string') {
              const gPath = saveProductUploadedImage({
                baseDir: WRITABLE_IMG_BASE,
                categoryName: category.name,
                productName: name,
                dataUrlOrBase64: b64,
                index: idx + 1
              });
              galleryArr.push(gPath);
            }
          });
        }

        // SEO fields with clean defaults
        const seoTitle = String(data.seo_title || `${name} | ${category.name} - KTECH Home Appliances`).trim();
        const seoDescription = String(data.seo_description || shortDesc || `${name} by KTECH Home Appliances under ${category.name}. Request factory direct pricing.`).trim();
        const seoKeywords = String(data.seo_keywords || `${name}, ${category.name}, ktech ${category.name}`).trim();
        const imageAlt = String(data.image_alt || name).trim();
        const canonicalUrl = String(data.canonical_url || `/products/${slug}`).trim();
        const ogTitle = String(data.og_title || seoTitle).trim();
        const ogDescription = String(data.og_description || seoDescription).trim();
        const robotsMeta = String(data.robots_meta || 'index, follow').trim();

        db.prepare(`
          INSERT INTO products (
            id, name, slug, sku, price, category_id, subcategory_id, short_description, full_description,
            image, gallery, specifications, features, variants, featured, status,
            seo_title, seo_description, seo_keywords, image_alt, canonical_url, og_title, og_description, robots_meta
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          id, name, slug, sku, price, category.id, subcategoryId, shortDesc, fullDesc,
          mainImageWeb, JSON.stringify(galleryArr), JSON.stringify(specsObj), JSON.stringify(featuresArr), JSON.stringify(variantsArr),
          featured, status, seoTitle, seoDescription, seoKeywords, imageAlt, canonicalUrl, ogTitle, ogDescription, robotsMeta
        );

        syncStaticApiFallbacks();
        const created = db.prepare(`
          SELECT p.*, c.name as category_name, c.slug as category_slug, s.name as subcategory_name
          FROM products p
          LEFT JOIN categories c ON p.category_id = c.id
          LEFT JOIN subcategories s ON p.subcategory_id = s.id
          WHERE p.id = ?
        `).get(id);

        return sendJson(res, 201, { success: true, message: 'Product created cleanly with Product_name image & SEO!', product: created });
      } catch (err) {
        return sendJson(res, 400, { success: false, error: err.message });
      }
    }

    // EDIT / UPDATE PRODUCT (Auto-renames image file & folder to Product_name on update)
    if (pathname.startsWith('/api/admin/products/') && (req.method === 'PUT' || req.method === 'POST')) {
      if (!requireAdmin(req, res)) return;
      const productId = pathname.replace('/api/admin/products/', '').trim();
      try {
        const existing = db.prepare(`
          SELECT p.*, c.name as category_name
          FROM products p
          LEFT JOIN categories c ON p.category_id = c.id
          WHERE p.id = ?
        `).get(productId);

        if (!existing) {
          return sendJson(res, 404, { success: false, error: 'Product not found.' });
        }

        const data = await parseRequestBody(req);
        const finalName = data.name !== undefined ? String(data.name).trim() : existing.name;
        if (!finalName) {
          return sendJson(res, 400, { success: false, error: 'Product Name cannot be empty.' });
        }

        const reqCategoryId = data.category_id !== undefined ? String(data.category_id).trim() : existing.category_id;
        const category = db.prepare('SELECT * FROM categories WHERE id = ? OR slug = ?').get(reqCategoryId, reqCategoryId);
        if (!category) {
          return sendJson(res, 400, { success: false, error: 'Invalid category. Products must belong to an existing listed category.' });
        }

        let subcategoryId = data.subcategory_id !== undefined
          ? (data.subcategory_id ? String(data.subcategory_id).trim() : null)
          : existing.subcategory_id;
        if (subcategoryId) {
          const sub = db.prepare('SELECT id FROM subcategories WHERE id = ? AND category_id = ?').get(subcategoryId, category.id);
          if (!sub) subcategoryId = null;
        }

        const slug = data.slug !== undefined ? makeUniqueSlug(data.slug || finalName, productId) : existing.slug;
        const sku = data.sku !== undefined ? String(data.sku).trim() : existing.sku;
        const price = data.price !== undefined ? Math.max(0, Number(data.price) || 0) : (Number(existing.price) || 0);
        const shortDesc = data.short_description !== undefined ? String(data.short_description).trim() : existing.short_description;
        const fullDesc = data.full_description !== undefined ? String(data.full_description).trim() : existing.full_description;
        const featured = data.featured !== undefined
          ? (data.featured === 0 || data.featured === false || data.featured === '0' ? 0 : 1)
          : existing.featured;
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

        // Determine existing gallery list
        const existingGallery = parseJsonSafe(existing.gallery, [existing.image]);
        const keptGallery = Array.isArray(data.existingGallery) ? data.existingGallery : existingGallery;

        // Rule 3: While Admin updates product, product image name automatically updates to Product_name
        let newMainImage = existing.image;
        const hasNewMainUpload = Boolean(data.imageUpload && typeof data.imageUpload === 'string');

        if (hasNewMainUpload) {
          // Delete old main image inside writable product folder if its filename/folder differs
          const oldMainDisk = resolveWebToDisk(WRITABLE_IMG_BASE, existing.image);
          newMainImage = saveProductUploadedImage({
            baseDir: WRITABLE_IMG_BASE,
            categoryName: category.name,
            productName: finalName,
            dataUrlOrBase64: data.imageUpload,
            index: 0
          });
          const newMainDisk = resolveWebToDisk(WRITABLE_IMG_BASE, newMainImage);
          if (
            oldMainDisk &&
            newMainDisk &&
            path.resolve(oldMainDisk) !== path.resolve(newMainDisk) &&
            existing.image.startsWith('/Images/') &&
            !existing.image.startsWith('/Images/Home/') &&
            !existing.image.startsWith('/Images/categories/') &&
            fs.existsSync(oldMainDisk)
          ) {
            try { fs.unlinkSync(oldMainDisk); } catch (_) {}
          }
        }

        // If serverless /tmp is used and bundled image exists in read-only BASE_DIR, stage copy into WRITABLE_IMG_BASE first
        if (WRITABLE_IMG_BASE !== BASE_DIR) {
          [existing.image, ...keptGallery].filter(Boolean).forEach(rel => {
            const bDisk = resolveWebToDisk(BASE_DIR, rel);
            const tDisk = resolveWebToDisk(WRITABLE_IMG_BASE, rel);
            if (bDisk && tDisk && fs.existsSync(bDisk) && !fs.existsSync(tDisk)) {
              fs.mkdirSync(path.dirname(tDisk), { recursive: true });
              fs.copyFileSync(bDisk, tDisk);
            }
          });
        }

        // Sync existing/renamed main image + remaining gallery images into Images/<Category>/<Product Name>/<Product_name>[_N].<ext>
        const synced = syncProductImages({
          baseDir: WRITABLE_IMG_BASE,
          targetCategoryName: category.name,
          targetProductName: finalName,
          currentImage: hasNewMainUpload ? newMainImage : existing.image,
          currentGallery: keptGallery,
          skipMainSync: hasNewMainUpload
        });

        const finalMainImage = synced.image || newMainImage;
        const finalGallery = synced.gallery.length ? synced.gallery : [finalMainImage];

        // Append newly uploaded gallery images in the same folder cleanly named Product_name_N.ext
        if (Array.isArray(data.galleryUploads)) {
          data.galleryUploads.forEach(b64 => {
            if (b64 && typeof b64 === 'string') {
              const gPath = saveProductUploadedImage({
                baseDir: WRITABLE_IMG_BASE,
                categoryName: category.name,
                productName: finalName,
                dataUrlOrBase64: b64,
                index: finalGallery.length
              });
              finalGallery.push(gPath);
            }
          });
        }

        // SEO fields
        const seoTitle = data.seo_title !== undefined ? String(data.seo_title).trim() : (existing.seo_title || `${finalName} | ${category.name}`);
        const seoDescription = data.seo_description !== undefined ? String(data.seo_description).trim() : (existing.seo_description || shortDesc);
        const seoKeywords = data.seo_keywords !== undefined ? String(data.seo_keywords).trim() : (existing.seo_keywords || '');
        const imageAlt = data.image_alt !== undefined ? String(data.image_alt).trim() : (existing.image_alt || finalName);
        const canonicalUrl = data.canonical_url !== undefined ? String(data.canonical_url).trim() : (existing.canonical_url || `/products/${slug}`);
        const ogTitle = data.og_title !== undefined ? String(data.og_title).trim() : (existing.og_title || seoTitle);
        const ogDescription = data.og_description !== undefined ? String(data.og_description).trim() : (existing.og_description || seoDescription);
        const robotsMeta = data.robots_meta !== undefined ? String(data.robots_meta).trim() : (existing.robots_meta || 'index, follow');

        db.prepare(`
          UPDATE products SET
            name = ?, slug = ?, sku = ?, price = ?, category_id = ?, subcategory_id = ?,
            short_description = ?, full_description = ?, image = ?, gallery = ?,
            specifications = ?, features = ?, variants = ?, featured = ?, status = ?,
            seo_title = ?, seo_description = ?, seo_keywords = ?, image_alt = ?,
            canonical_url = ?, og_title = ?, og_description = ?, robots_meta = ?,
            updated_at = datetime('now')
          WHERE id = ?
        `).run(
          finalName, slug, sku, price, category.id, subcategoryId,
          shortDesc, fullDesc, finalMainImage, JSON.stringify(finalGallery),
          JSON.stringify(specsObj), JSON.stringify(featuresArr), JSON.stringify(variantsArr), featured, status,
          seoTitle, seoDescription, seoKeywords, imageAlt, canonicalUrl, ogTitle, ogDescription, robotsMeta,
          productId
        );

        syncStaticApiFallbacks();
        const updated = db.prepare(`
          SELECT p.*, c.name as category_name, c.slug as category_slug, s.name as subcategory_name
          FROM products p
          LEFT JOIN categories c ON p.category_id = c.id
          LEFT JOIN subcategories s ON p.subcategory_id = s.id
          WHERE p.id = ?
        `).get(productId);

        return sendJson(res, 200, {
          success: true,
          message: 'Product updated cleanly and product image synchronized to Product_name.',
          product: updated
        });
      } catch (err) {
        return sendJson(res, 400, { success: false, error: err.message });
      }
    }

    // DELETE PRODUCT
    if (pathname.startsWith('/api/admin/products/') && req.method === 'DELETE') {
      if (!requireAdmin(req, res)) return;
      const productId = pathname.replace('/api/admin/products/', '').trim();
      try {
        const existing = db.prepare(`
          SELECT p.*, c.name as category_name
          FROM products p LEFT JOIN categories c ON p.category_id = c.id
          WHERE p.id = ?
        `).get(productId);

        if (!existing) {
          return sendJson(res, 404, { success: false, error: 'Product not found.' });
        }

        db.prepare('DELETE FROM products WHERE id = ?').run(productId);
        deleteProductImages({
          baseDir: WRITABLE_IMG_BASE,
          categoryName: existing.category_name || 'Cookware',
          productName: existing.name,
          image: existing.image,
          gallery: parseJsonSafe(existing.gallery, [])
        });

        syncStaticApiFallbacks();
        return sendJson(res, 200, { success: true, message: `Product "${existing.name}" deleted cleanly.` });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    // ADMIN SEO ROUTES (Pages + Categories)
    if (pathname === '/api/admin/seo' && req.method === 'GET') {
      if (!requireAdmin(req, res)) return;
      try {
        const pages = db.prepare('SELECT * FROM page_seo ORDER BY rowid ASC').all();
        const categories = db.prepare('SELECT id, name, slug, description, image, seo_title, seo_description, seo_keywords FROM categories ORDER BY order_num ASC').all();
        return sendJson(res, 200, { success: true, pages, categories });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (pathname.startsWith('/api/admin/seo/page/') && req.method === 'PUT') {
      if (!requireAdmin(req, res)) return;
      const pageKey = pathname.replace('/api/admin/seo/page/', '').trim();
      try {
        const existing = db.prepare('SELECT * FROM page_seo WHERE page_key = ?').get(pageKey);
        if (!existing) {
          return sendJson(res, 404, { success: false, error: 'SEO Page record not found.' });
        }
        const data = await parseRequestBody(req);
        db.prepare(`
          UPDATE page_seo SET
            seo_title = ?, seo_description = ?, seo_keywords = ?,
            og_title = ?, og_description = ?, canonical_url = ?, robots_meta = ?,
            updated_at = datetime('now')
          WHERE page_key = ?
        `).run(
          data.seo_title !== undefined ? String(data.seo_title).trim() : existing.seo_title,
          data.seo_description !== undefined ? String(data.seo_description).trim() : existing.seo_description,
          data.seo_keywords !== undefined ? String(data.seo_keywords).trim() : existing.seo_keywords,
          data.og_title !== undefined ? String(data.og_title).trim() : existing.og_title,
          data.og_description !== undefined ? String(data.og_description).trim() : existing.og_description,
          data.canonical_url !== undefined ? String(data.canonical_url).trim() : existing.canonical_url,
          data.robots_meta !== undefined ? String(data.robots_meta).trim() : existing.robots_meta,
          pageKey
        );
        return sendJson(res, 200, { success: true, message: `SEO settings updated for ${existing.page_name}.` });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (pathname.startsWith('/api/admin/seo/category/') && req.method === 'PUT') {
      if (!requireAdmin(req, res)) return;
      const catId = pathname.replace('/api/admin/seo/category/', '').trim();
      try {
        const cat = db.prepare('SELECT * FROM categories WHERE id = ?').get(catId);
        if (!cat) {
          return sendJson(res, 404, { success: false, error: 'Category not found.' });
        }
        const data = await parseRequestBody(req);
        let newImage = cat.image;
        if (data.imageUpload && typeof data.imageUpload === 'string') {
          newImage = saveCategoryUploadedImage({
            baseDir: WRITABLE_IMG_BASE,
            categoryName: cat.name,
            dataUrlOrBase64: data.imageUpload
          });
        }
        db.prepare(`
          UPDATE categories SET
            description = ?, image = ?, seo_title = ?, seo_description = ?, seo_keywords = ?,
            updated_at = datetime('now')
          WHERE id = ?
        `).run(
          data.description !== undefined ? String(data.description).trim() : cat.description,
          newImage,
          data.seo_title !== undefined ? String(data.seo_title).trim() : cat.seo_title,
          data.seo_description !== undefined ? String(data.seo_description).trim() : cat.seo_description,
          data.seo_keywords !== undefined ? String(data.seo_keywords).trim() : cat.seo_keywords,
          catId
        );
        syncStaticApiFallbacks();
        return sendJson(res, 200, { success: true, message: `Updated category & SEO for ${cat.name}.` });
      } catch (err) {
        return sendJson(res, 400, { success: false, error: err.message });
      }
    }

    // Lead Status Updates (Admin)
    if (pathname.startsWith('/api/admin/enquiries/') && req.method === 'PATCH') {
      if (!requireAdmin(req, res)) return;
      const enqId = pathname.replace('/api/admin/enquiries/', '').trim();
      try {
        const data = await parseRequestBody(req);
        db.prepare('UPDATE enquiries SET status = ? WHERE id = ?').run(String(data.status || 'contacted'), enqId);
        return sendJson(res, 200, { success: true });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    // ------------------------------------------
    // PUBLIC SITE READ & LEAD SUBMISSION ENDPOINTS
    // ------------------------------------------
    if (pathname === '/api/config' && req.method === 'GET') {
      try {
        const rows = db.prepare('SELECT key, value FROM settings').all();
        const config = {};
        rows.forEach(r => (config[r.key] = r.value));
        return sendJson(res, 200, { success: true, config });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (pathname === '/api/categories' && req.method === 'GET') {
      try {
        const categories = db.prepare(`
          SELECT c.*, COUNT(p.id) as product_count
          FROM categories c
          LEFT JOIN products p ON p.category_id = c.id AND p.status = 'published'
          GROUP BY c.id
          ORDER BY c.order_num ASC
        `).all();
        return sendJson(res, 200, { success: true, count: categories.length, categories });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (pathname === '/api/subcategories' && req.method === 'GET') {
      try {
        let sql = `
          SELECT s.*, c.name as category_name, c.slug as category_slug, COUNT(p.id) as product_count
          FROM subcategories s
          LEFT JOIN categories c ON s.category_id = c.id
          LEFT JOIN products p ON p.subcategory_id = s.id AND p.status = 'published'
        `;
        const params = [];
        if (query.category) {
          sql += ` WHERE (s.category_id = ? OR c.slug = ?)`;
          params.push(query.category, query.category);
        }
        sql += ` GROUP BY s.id ORDER BY s.order_num ASC`;

        const subcategories = db.prepare(sql).all(...params);
        return sendJson(res, 200, { success: true, count: subcategories.length, subcategories });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (pathname.startsWith('/api/categories/') && req.method === 'GET') {
      const rest = pathname.replace('/api/categories/', '').trim();
      const parts = rest.split('/').filter(Boolean);

      try {
        if (parts.length === 2) {
          const [catSlug, subcatSlug] = parts;
          const category = db.prepare('SELECT * FROM categories WHERE slug = ? OR id = ?').get(catSlug, catSlug);
          if (!category) return sendJson(res, 404, { success: false, error: 'Category not found' });

          const subcategory = db.prepare(`
            SELECT s.*, c.name as category_name, c.slug as category_slug
            FROM subcategories s
            JOIN categories c ON s.category_id = c.id
            WHERE (s.slug = ? OR s.id = ?) AND s.category_id = ?
          `).get(subcatSlug, subcatSlug, category.id);
          if (!subcategory) return sendJson(res, 404, { success: false, error: 'Subcategory not found' });

          const products = db.prepare(`
            SELECT p.*, c.name as category_name, c.slug as category_slug, s.name as subcategory_name, s.slug as subcategory_slug
            FROM products p
            LEFT JOIN categories c ON p.category_id = c.id
            LEFT JOIN subcategories s ON p.subcategory_id = s.id
            WHERE p.subcategory_id = ? AND p.status = 'published'
            ORDER BY p.featured DESC, p.name ASC
          `).all(subcategory.id);

          return sendJson(res, 200, { success: true, category, subcategory, products });
        } else {
          const slug = parts[0];
          const category = db.prepare('SELECT * FROM categories WHERE slug = ? OR id = ?').get(slug, slug);
          if (!category) return sendJson(res, 404, { success: false, error: 'Category not found' });

          const subcategories = db.prepare(`
            SELECT s.*, COUNT(p.id) as product_count
            FROM subcategories s
            LEFT JOIN products p ON p.subcategory_id = s.id AND p.status = 'published'
            WHERE s.category_id = ?
            GROUP BY s.id
            ORDER BY s.order_num ASC
          `).all(category.id);

          const products = db.prepare(`
            SELECT p.*, c.name as category_name, c.slug as category_slug, s.name as subcategory_name, s.slug as subcategory_slug
            FROM products p
            LEFT JOIN categories c ON p.category_id = c.id
            LEFT JOIN subcategories s ON p.subcategory_id = s.id
            WHERE p.category_id = ? AND p.status = 'published'
            ORDER BY p.featured DESC, p.name ASC
          `).all(category.id);

          return sendJson(res, 200, { success: true, category, subcategories, products });
        }
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (pathname === '/api/products' && req.method === 'GET') {
      try {
        let sql = `
          SELECT p.*, c.name as category_name, c.slug as category_slug, s.name as subcategory_name, s.slug as subcategory_slug
          FROM products p
          LEFT JOIN categories c ON p.category_id = c.id
          LEFT JOIN subcategories s ON p.subcategory_id = s.id
          WHERE p.status = 'published'
        `;
        const params = [];
        if (query.category) {
          sql += ` AND (p.category_id = ? OR c.slug = ?)`;
          params.push(query.category, query.category);
        }
        if (query.subcategory) {
          sql += ` AND (p.subcategory_id = ? OR s.slug = ?)`;
          params.push(query.subcategory, query.subcategory);
        }
        if (query.featured) {
          sql += ` AND p.featured = 1`;
        }
        if (query.search) {
          sql += ` AND (p.name LIKE ? OR p.short_description LIKE ? OR p.sku LIKE ?)`;
          const term = `%${query.search.trim()}%`;
          params.push(term, term, term);
        }
        sql += ` ORDER BY p.featured DESC, p.created_at DESC`;

        const products = db.prepare(sql).all(...params);
        return sendJson(res, 200, { success: true, count: products.length, products });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (pathname.startsWith('/api/products/') && req.method === 'GET') {
      const slug = pathname.replace('/api/products/', '').trim();
      try {
        const product = db.prepare(`
          SELECT p.*, c.name as category_name, c.slug as category_slug, s.name as subcategory_name, s.slug as subcategory_slug
          FROM products p
          LEFT JOIN categories c ON p.category_id = c.id
          LEFT JOIN subcategories s ON p.subcategory_id = s.id
          WHERE p.slug = ? OR p.id = ?
        `).get(slug, slug);

        if (!product) {
          return sendJson(res, 404, { success: false, error: 'Product not found' });
        }

        const related = db.prepare(`
          SELECT id, name, slug, price, image, image_alt, sku, short_description
          FROM products
          WHERE category_id = ? AND id != ? AND status = 'published'
          LIMIT 4
        `).all(product.category_id, product.id);

        return sendJson(res, 200, {
          success: true,
          product: {
            ...product,
            gallery: parseJsonSafe(product.gallery, [product.image]),
            specifications: parseJsonSafe(product.specifications, {}),
            features: parseJsonSafe(product.features, []),
            variants: parseJsonSafe(product.variants, [])
          },
          related
        });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (pathname === '/api/stores' && req.method === 'GET') {
      try {
        const stores = db.prepare('SELECT * FROM stores ORDER BY order_num ASC').all();
        return sendJson(res, 200, { success: true, count: stores.length, stores });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (pathname === '/api/blogs' && req.method === 'GET') {
      try {
        const blogs = db.prepare("SELECT * FROM blogs WHERE status = 'published' ORDER BY created_at DESC").all();
        return sendJson(res, 200, { success: true, count: blogs.length, blogs });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (pathname.startsWith('/api/blogs/') && req.method === 'GET') {
      const slug = decodeURIComponent(pathname.replace('/api/blogs/', '').trim());
      try {
        const blog = db.prepare("SELECT * FROM blogs WHERE (slug = ? OR id = ?) AND status = 'published'").get(slug, slug);
        if (!blog) {
          return sendJson(res, 404, { success: false, error: 'Blog article not found' });
        }
        const related = db.prepare("SELECT * FROM blogs WHERE id != ? AND status = 'published' ORDER BY created_at DESC LIMIT 2").all(blog.id);
        return sendJson(res, 200, { success: true, blog, related });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if ((pathname === '/api/enquiries' || pathname === '/api/contact') && req.method === 'POST') {
      try {
        const data = await parseRequestBody(req);
        const { name, phone, email, subject, message, enquiryType, categoryId, productId, city, sourceUrl } = data;
        if (!name || !phone || !message) {
          return sendJson(res, 400, {
            success: false,
            error: 'Full Name, Phone Number, and Message / Requirement are required.'
          });
        }
        const referenceId = 'KT-ENQ-' + Date.now().toString(36).toUpperCase() + '-' + Math.floor(100 + Math.random() * 900);
        db.prepare(`
          INSERT INTO enquiries (
            reference_id, name, phone, email, city, enquiry_type,
            category_id, product_id, subject, message, source_url
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          referenceId,
          String(name).trim(),
          String(phone).trim(),
          email ? String(email).trim() : null,
          city ? String(city).trim() : null,
          enquiryType ? String(enquiryType).trim() : 'Product Enquiry',
          categoryId ? String(categoryId).trim() : null,
          productId ? String(productId).trim() : null,
          subject ? String(subject).trim() : 'Website Product Enquiry',
          String(message).trim(),
          sourceUrl ? String(sourceUrl).trim() : null
        );
        return sendJson(res, 201, {
          success: true,
          message: 'Thank you! Your enquiry has been received successfully. Our sales team will connect with you within 24 hours.',
          referenceId,
          whatsappUrl: `https://wa.me/917708878603?text=${encodeURIComponent(`Hello KTECH, I submitted enquiry ref ${referenceId} regarding: ${subject || 'Product Catalogue'}`)}`
        });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: 'Database error saving enquiry: ' + err.message });
      }
    }

    if (pathname === '/api/enquiries' && req.method === 'GET') {
      if (!requireAdmin(req, res)) return;
      try {
        const enquiries = db.prepare('SELECT * FROM enquiries ORDER BY created_at DESC').all();
        return sendJson(res, 200, { success: true, count: enquiries.length, enquiries });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (pathname === '/api/quotes' && req.method === 'POST') {
      try {
        const data = await parseRequestBody(req);
        const {
          customerName, companyName, phone, email, customerType,
          categoryId, productId, product, quantity, budgetRange, deliveryLocation,
          requiredDate, customizationNotes
        } = data;
        const resolvedProduct = productId || product || null;
        if (!customerName || !phone) {
          return sendJson(res, 400, { success: false, error: 'Full Name and Phone Number are required to request a quote.' });
        }
        const referenceId = 'KT-QUO-' + Date.now().toString(36).toUpperCase() + '-' + Math.floor(100 + Math.random() * 900);
        db.prepare(`
          INSERT INTO quotes (
            reference_id, customer_name, company_name, phone, email,
            customer_type, category_id, product_id, quantity, budget_range,
            delivery_location, required_date, customization_notes
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          referenceId,
          String(customerName).trim(),
          companyName ? String(companyName).trim() : null,
          String(phone).trim(),
          email ? String(email).trim() : null,
          customerType ? String(customerType).trim() : 'Corporate',
          categoryId ? String(categoryId).trim() : null,
          resolvedProduct ? String(resolvedProduct).trim() : null,
          quantity ? String(quantity).trim() : 'Standard Bulk',
          budgetRange ? String(budgetRange).trim() : null,
          deliveryLocation ? String(deliveryLocation).trim() : null,
          requiredDate ? String(requiredDate).trim() : null,
          customizationNotes ? String(customizationNotes).trim() : null
        );
        return sendJson(res, 201, {
          success: true,
          message: 'Quotation request submitted successfully! Our B2B commercial desk will prepare your quotation within 24 hours.',
          referenceId,
          whatsappUrl: `https://wa.me/917708878603?text=${encodeURIComponent(`Hello KTECH, I submitted bulk quotation request ref ${referenceId} for ${quantity || 'bulk supply'}.`)}`
        });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: 'Database error saving quotation: ' + err.message });
      }
    }

    if (pathname === '/api/quotes' && req.method === 'GET') {
      if (!requireAdmin(req, res)) return;
      try {
        const quotes = db.prepare('SELECT * FROM quotes ORDER BY created_at DESC').all();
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
    pathname = '/categories.html';
  } else if (pathname.startsWith('/blogs/') && !path.extname(pathname)) {
    pathname = '/blogs.html';
  }

  const safePath = path.normalize(decodeURIComponent(pathname)).replace(/^(\.\.[\/\\])+/, '');
  let filePath = path.join(BASE_DIR, safePath);

  if (!filePath.startsWith(BASE_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('403 Forbidden');
    return;
  }

  // Fallback to runtime /tmp/ktech-storage when running on serverless read-only FS
  if (!fs.existsSync(filePath) && WRITABLE_IMG_BASE !== BASE_DIR) {
    const tmpCandidate = path.join(WRITABLE_IMG_BASE, safePath);
    if (tmpCandidate.startsWith(WRITABLE_IMG_BASE) && fs.existsSync(tmpCandidate)) {
      filePath = tmpCandidate;
    }
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`
        <!doctype html>
        <html lang="en">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width,initial-scale=1">
          <title>404 - Page Not Found | KTECH Home Appliances</title>
          <link rel="stylesheet" href="/styles.css?v=18">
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
      fs.readFile(filePath, 'utf8', (readErr, htmlRaw) => {
        if (readErr) {
          res.writeHead(500);
          res.end('Internal Error');
          return;
        }
        const injected = injectSeoIntoHtml(htmlRaw, req, originalPathname);
        const buf = Buffer.from(injected, 'utf8');
        res.writeHead(200, {
          'Content-Type': contentType,
          'Content-Length': buf.length,
          'Cache-Control': 'no-cache, no-store, must-revalidate'
        });
        res.end(buf);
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
  server.listen(PORT, '0.0.0.0', () => {
    console.log('====================================================');
    console.log(` KTECH Home Appliances Web Server Running!`);
    console.log(` Local URL:     http://localhost:${PORT}`);
    console.log(` Admin Portal:  http://localhost:${PORT}/admin`);
    console.log(` Sitemap XML:   http://localhost:${PORT}/sitemap.xml`);
    console.log('====================================================');
  });
}

module.exports = server;
