/**
 * KTECH Home Appliances - Main Frontend Engine
 * Phase 1: Shared Layout, Navigation, Category Dropdowns, Modal Dialogs & Lead Management
 */

const SITE_CONFIG = {
  companyName: 'KTECH Home Appliances',
  phone: '+91 77088 78603',
  phoneRaw: '917708878603',
  email: 'sales@ktechappliances.com',
  address: 'KTech Factory & Direct Dispatch Hub, Coimbatore, Tamil Nadu 641001',
  whatsappLink: 'https://wa.me/917708878603'
};

// Universal image URL normalizer & safe URL encoder (supports spaces & & cleanly)
window.normalizeImg = function(img, fallback = '/Images/categories/Cookware.png') {
  if (!img) return fallback;
  if (img.startsWith('http://') || img.startsWith('https://') || img.startsWith('data:')) return img;
  const normalized = img.startsWith('/') ? img : '/' + img;
  return normalized
    .split('/')
    .map((seg, i) => {
      if (i === 0 || !seg) return seg;
      try {
        return encodeURIComponent(decodeURIComponent(seg));
      } catch (_) {
        return encodeURIComponent(seg);
      }
    })
    .join('/');
};

// Default Catalogue Seed Data (backed by SQLite via /api/categories)
const defaultCategories = [
  ['Cookware', '/Images/categories/Cookware.png', 'cookware'],
  ['Tri-Ply Cookware', '/Images/categories/Tri-Ply_Cookware.jpg', 'tri-ply-cookware'],
  ['LPG Gas Stoves', '/Images/categories/LPG_Gas_Stoves.jpg', 'lpg-gas-stoves'],
  ['Electrical Appliances', '/Images/categories/Electronic_Appliances.jpg', 'electrical-appliances'],
  ['Dinner Sets', '/Images/categories/Dinner_Sets.png', 'dinner-sets'],
  ['Drinkware', '/Images/categories/Drinkware.jpg', 'drinkware'],
  ['Insulated Hot Boxes', '/Images/categories/Dining_Serving.jpg', 'insulated-hot-boxes'],
  ['Insulated Lunch Boxes', '/Images/categories/Insulated_Lunch_Boxes.jpg', 'insulated-lunch-boxes'],
  ['Storage Containers', '/Images/categories/Storage_Containers.jpg', 'storage-containers'],
  ['Stainless Steel Combo Sets', '/Images/categories/Combo_Gift_Sets.jpg', 'stainless-steel-combo-sets']
];

// ==========================================================================
// PRODUCT PRICING, SEPARATE QUOTE CART & RIGHT-SIDE QUOTE SIDEBAR
// ==========================================================================
const QUOTE_STORAGE_KEY = 'ktech_quote_list_v1';
window.__ktechProdRegistry = window.__ktechProdRegistry || {};

window.formatPriceINR = function(price) {
  const num = Number(price);
  if (!Number.isFinite(num) || num <= 0) return '₹1,990';
  return '₹' + Math.round(num).toLocaleString('en-IN');
};

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getQuoteList() {
  try {
    const raw = localStorage.getItem(QUOTE_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

function saveQuoteList(list) {
  try {
    localStorage.setItem(QUOTE_STORAGE_KEY, JSON.stringify(list));
  } catch (_) {}
  updateAllQuoteUI();
}

function getQuoteTotals(list = getQuoteList()) {
  const uniqueCount = list.length;
  const totalQty = list.reduce((sum, it) => sum + (Number(it.qty) || 1), 0);
  const estAmount = list.reduce((sum, it) => sum + (Number(it.price) || 0) * (Number(it.qty) || 1), 0);
  return { uniqueCount, totalQty, estAmount };
}

window.getProductUrl = function(p) {
  if (!p) return '/products';
  const catSlug = p.category_slug || p.category_id || 'cookware';
  const prodSlug = p.slug || p.id || '';
  if (!prodSlug) return '/products';
  return '/' + encodeURIComponent(catSlug) + '/' + encodeURIComponent(prodSlug);
};

window.getVariantLabel = function(v) {
  if (!v) return '';
  if (typeof v === 'object') return String(v.label || v.name || v.size || '').trim();
  return String(v).trim();
};

window.registerQuoteProduct = function(p) {
  if (!p) return '';
  const key = String(p.id || p.slug || p.name || '').trim();
  if (!key) return '';
  window.__ktechProdRegistry[key] = {
    id: p.id || key,
    name: p.name || 'KTECH Appliance',
    brand: p.brand ? String(p.brand).trim() : '',
    slug: p.slug || '',
    category_slug: p.category_slug || p.category_id || '',
    category_id: p.category_id || '',
    price: Number(p.price) || 0,
    category_name: p.category_name || '',
    variants: parseProdJsonList(p.variants),
    image: window.normalizeImg ? window.normalizeImg(p.image) : (p.image || '/Images/categories/Cookware.png')
  };
  return key;
};

function parseProdJsonList(raw) {
  if (Array.isArray(raw)) return raw;
  if (!raw || typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

function getProductShowcaseBadge(p) {
  const cat = String(p.category_id || '').toLowerCase();
  if (cat === 'stainless-steel-combo-sets' || cat === 'combo-gifts' || cat === 'festival-gifts') return 'Combo Value';
  if (cat === 'triply-cookware') return 'Pro Chef Series';
  if (cat === 'insulated-hot-boxes' || cat === 'insulated-lunch-boxes') return 'Thermal Lock';
  if (cat === 'storage-containers') return 'Airtight Seal';
  const idStr = String(p.id || p.slug || '');
  const digits = idStr.replace(/\D+/g, '');
  const num = digits ? parseInt(digits, 10) : idStr.length;
  const labels = ['Best Seller', 'Kitchen Must Have', 'Factory Direct', 'Popular Choice'];
  return labels[num % labels.length];
}

window.renderProductCardHtml = function(p) {
  const key = window.registerQuoteProduct(p);
  const imgSrc = window.normalizeImg ? window.normalizeImg(p.image) : (p.image && p.image.startsWith('/') ? p.image : '/' + (p.image || ''));
  const alt = escHtml(p.image_alt || p.name);
  const nameHtml = escHtml(p.name);
  const prodUrl = window.getProductUrl(p);
  const list = getQuoteList();
  const inCart = list.find(it => String(it.prodId || it.id) === String(key));
  const addBtnClass = inCart ? 'btn-add-quote is-added' : 'btn-add-quote';
  const addBtnLabel = inCart ? `✓ In Quote (${inCart.qty})` : '+ Add to Quote';

  const badgeLabel = escHtml(getProductShowcaseBadge(p));
  const brandText = p.brand ? String(p.brand).trim() : '';
  const featuresArr = parseProdJsonList(p.features).filter(Boolean).slice(0, 3);
  const highlightsHtml = escHtml(
    featuresArr.length ? featuresArr.join(' | ') : (p.short_description || p.category_name || 'Engineered for everyday durability')
  );
  const variantsArr = parseProdJsonList(p.variants).map(window.getVariantLabel).filter(Boolean);
  let variantLabel = p.category_name || 'KTECH Original';
  if (variantsArr.length === 1) {
    variantLabel = variantsArr[0];
  } else if (variantsArr.length > 1) {
    variantLabel = `${variantsArr[0]} · +${variantsArr.length - 1} Variant${variantsArr.length > 2 ? 's' : ''}`;
  }
  const variantHtml = escHtml(variantLabel);

  return `
    <article class="category-card ktech-product-card" data-product-id="${escHtml(key)}">
      <a href="${prodUrl}" class="ktech-prod-img-wrap">
        <span class="ktech-prod-ribbon">${badgeLabel}</span>
        <img loading="lazy" src="${imgSrc}" alt="${alt}" onload="if(this.naturalHeight > this.naturalWidth * 0.95) this.classList.add('is-tall-img');">
      </a>
      <div class="card-bottom ktech-prod-body">
        ${brandText ? `<div class="ktech-prod-brand">${escHtml(brandText)}</div>` : ''}
        <h3 class="ktech-prod-title">
          <a href="${prodUrl}">${nameHtml}</a>
        </h3>
        <p class="ktech-prod-highlights">${highlightsHtml}</p>
        <div class="ktech-prod-variant-row">
          <span class="ktech-prod-variant-pill">${variantHtml}</span>
        </div>
        <div class="ktech-prod-price-row">
          <span class="ktech-prod-price">${window.formatPriceINR(p.price)}</span>
          <span class="ktech-prod-price-note">Factory Rate</span>
        </div>
        <button type="button" class="ktech-prod-bulk-badge" onclick="handleBulkQuoteByKey('${escHtml(key)}')">
          Request Bulk Quote ↗
        </button>
        <div class="ktech-prod-actions">
          <button type="button" class="${addBtnClass}" data-qid="${escHtml(key)}" onclick="handleAddToQuoteByKey('${escHtml(key)}', this)">
            ${addBtnLabel}
          </button>
          <button type="button" class="btn-bulk-quote" onclick="handleBulkQuoteByKey('${escHtml(key)}')">
            Request Bulk Quote ↗
          </button>
        </div>
      </div>
    </article>
  `;
};

window.renderCategoryCardHtml = function(c) {
  if (!c) return '';
  const slug = encodeURIComponent(c.slug || c.id || '');
  const catUrl = `/categories/${slug}`;
  const imgSrc = window.normalizeImg ? window.normalizeImg(c.image) : (c.image || '/Images/categories/Cookware.png');
  const nameText = String(c.name || 'KTECH Category');
  const count = Number(c.product_count) || 0;
  const countLabel = `${count} Product${count === 1 ? '' : 's'} Available`;
  const ribbonText = count >= 2 ? 'Popular Range' : 'Featured Collection';
  const desc = String(c.description || `Explore precision-crafted KTECH ${nameText} models engineered for modern kitchens and commercial gifting.`);

  return `
    <article class="category-card ktech-product-card" data-category-slug="${escHtml(c.slug || c.id || '')}">
      <a href="${catUrl}" class="ktech-prod-img-wrap">
        <span class="ktech-prod-ribbon">${escHtml(ribbonText)}</span>
        <img loading="lazy" src="${imgSrc}" alt="${escHtml(nameText)}" onload="if(this.naturalHeight > this.naturalWidth * 0.95) this.classList.add('is-tall-img');">
      </a>
      <div class="card-bottom ktech-prod-body">
        <h3 class="ktech-prod-title">
          <a href="${catUrl}">${escHtml(nameText)}</a>
        </h3>
        <p class="ktech-prod-highlights">${escHtml(desc)}</p>
        <div class="ktech-prod-variant-row">
          <span class="ktech-prod-variant-pill">${escHtml(countLabel)}</span>
        </div>
        <div class="ktech-prod-price-row">
          <span class="ktech-prod-price" style="font-size:16px !important;">Factory Direct</span>
          <span class="ktech-prod-price-note">Retail &amp; Wholesale</span>
        </div>
        <button type="button" class="ktech-prod-bulk-badge" onclick="openQuoteModal('${escHtml(nameText)}')">
          Category Quote ↗
        </button>
        <div class="ktech-prod-actions">
          <a href="${catUrl}" class="btn-add-quote" style="text-decoration:none;">
            Explore Range →
          </a>
        </div>
      </div>
    </article>
  `;
};

window.renderCollectionBannerHtml = function({ eyebrow, title, image } = {}) {
  const safeEyebrow = escHtml(eyebrow || 'DIRECT FACTORY PRICING · RETAIL & BULK SUPPLY');
  const safeTitle = escHtml(title || 'Explore Complete KTECH Cookware & Kitchen Appliances — Bulk Tier Pricing Available');
  const safeImg = image ? (window.normalizeImg ? window.normalizeImg(image) : image) : '';

  return `
    <div class="ktech-collection-banner">
      <div class="ktech-banner-left">
        ${safeImg ? `
          <div class="ktech-banner-thumb">
            <img src="${safeImg}" alt="${safeTitle}">
          </div>
        ` : `
          <div class="ktech-banner-icon" aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 2l2.9 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l7.1-1.01L12 2z"/>
            </svg>
          </div>
        `}
        <div class="ktech-banner-copy">
          <span class="ktech-banner-eyebrow">${safeEyebrow}</span>
          <h1 class="ktech-banner-title">${safeTitle}</h1>
        </div>
      </div>
      <div class="ktech-banner-tiers">
        <button type="button" class="ktech-tier-card" onclick="openQuoteSidebar('bulk-quote', { name: 'Retail & Festive Gift Enquiry' })">
          <strong>RETAIL &amp; GIFT</strong>
          <span>Factory Unit Rate</span>
        </button>
        <button type="button" class="ktech-tier-card" onclick="openQuoteSidebar('bulk-quote', { name: '25+ Units Bulk Wholesale Quote' })">
          <strong>25+ UNITS</strong>
          <span>Dealer Tier Pricing</span>
        </button>
        <button type="button" class="ktech-tier-card" onclick="openQuoteSidebar('bulk-quote', { name: '100+ Units Custom Branded Supply' })">
          <strong>100+ UNITS</strong>
          <span>Custom Logo Pack</span>
        </button>
      </div>
    </div>
  `;
};

window.addProductToQuote = function(prod, qty = 1, openDrawer = false) {
  if (!prod || !prod.name) return;
  const list = getQuoteList();
  const baseProdId = String(prod.id || prod.slug || prod.name);
  const variant = String(prod.selectedVariant || prod.variant || '').trim();
  const itemId = variant ? `${baseProdId}::${variant}` : baseProdId;
  const existing = list.find(it => String(it.id) === itemId);
  const addQty = Math.max(1, Number(qty) || 1);
  if (existing) {
    existing.qty = (Number(existing.qty) || 1) + addQty;
    if (prod.price) existing.price = Number(prod.price);
    if (prod.image) existing.image = prod.image;
    if (prod.category_slug) existing.category_slug = prod.category_slug;
  } else {
    list.push({
      id: itemId,
      prodId: baseProdId,
      name: prod.name,
      variant,
      slug: prod.slug || '',
      category_slug: prod.category_slug || prod.category_id || '',
      price: Number(prod.price) || 0,
      image: prod.image || '/Images/categories/Cookware.png',
      qty: addQty
    });
  }
  saveQuoteList(list);
  const displayLabel = variant ? `${prod.name} (${variant})` : prod.name;
  if (openDrawer) {
    openQuoteSidebar('quote-list');
  } else {
    showQuoteToast(`Added "${displayLabel}" to Separate Quote`);
  }
};

window.handleAddToQuoteByKey = function(key, btnEl) {
  const prod = window.__ktechProdRegistry[key];
  if (!prod) return;
  window.addProductToQuote(prod, 1, false);
  if (btnEl) {
    btnEl.classList.add('is-added');
  }
};

window.handleBulkQuoteByKey = function(key) {
  const prod = window.__ktechProdRegistry[key];
  if (!prod) return;
  openQuoteSidebar('bulk-quote', prod);
};

function updateQuoteItemQty(idx, delta) {
  const list = getQuoteList();
  if (!list[idx]) return;
  const next = (Number(list[idx].qty) || 1) + delta;
  if (next <= 0) {
    list.splice(idx, 1);
  } else {
    list[idx].qty = next;
  }
  saveQuoteList(list);
}

function setQuoteItemQty(idx, val) {
  const list = getQuoteList();
  if (!list[idx]) return;
  const parsed = parseInt(val, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    list.splice(idx, 1);
  } else {
    list[idx].qty = parsed;
  }
  saveQuoteList(list);
}

function removeQuoteItem(idx) {
  const list = getQuoteList();
  list.splice(idx, 1);
  saveQuoteList(list);
}

function clearQuoteList() {
  saveQuoteList([]);
}

function showQuoteToast(message) {
  let toast = document.getElementById('ktech-quote-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'ktech-quote-toast';
    toast.className = 'ktech-quote-toast';
    document.body.appendChild(toast);
  }
  toast.innerHTML = `
    <span class="ktech-toast-msg">✓ ${escHtml(message)}</span>
    <button type="button" class="ktech-toast-action" onclick="openQuoteSidebar('quote-list')">View Quote →</button>
  `;
  toast.classList.add('show');
  clearTimeout(window.__quoteToastTimer);
  window.__quoteToastTimer = setTimeout(() => {
    toast.classList.remove('show');
  }, 3600);
}

function updateAllQuoteUI() {
  const list = getQuoteList();
  const { uniqueCount, totalQty } = getQuoteTotals(list);

  // Sync product card "+ Add to Quote" buttons visible in DOM
  document.querySelectorAll('.btn-add-quote[data-qid]').forEach(btn => {
    const qid = btn.getAttribute('data-qid');
    const found = list.find(it => String(it.id) === String(qid));
    if (found) {
      btn.classList.add('is-added');
      btn.textContent = `✓ In Quote (${found.qty})`;
    } else {
      btn.classList.remove('is-added');
      btn.textContent = '+ Add to Quote';
    }
  });

  // Sync Navbar Quote Bag & Mobile Badges
  document.querySelectorAll('.quote-count-badge').forEach(badge => {
    badge.textContent = String(uniqueCount);
    badge.style.display = uniqueCount > 0 ? 'inline-flex' : 'none';
  });
  const navBagLabel = document.getElementById('nav-quote-bag-count');
  if (navBagLabel) navBagLabel.textContent = String(uniqueCount);

  // Sync Sidebar if rendered
  renderQuoteSidebarBody();
  if (typeof window.syncDedicatedQuotePageCart === 'function') {
    window.syncDedicatedQuotePageCart();
  }
}

let activeSidebarTab = 'quote-list';
let activeBulkPresetProduct = null;

function ensureQuoteSidebarDOM() {
  if (document.getElementById('ktech-quote-sidebar')) return;

  const backdrop = document.createElement('div');
  backdrop.id = 'ktech-quote-backdrop';
  backdrop.className = 'ktech-quote-backdrop';
  backdrop.onclick = closeModals;
  document.body.appendChild(backdrop);

  const sidebar = document.createElement('aside');
  sidebar.id = 'ktech-quote-sidebar';
  sidebar.className = 'ktech-quote-sidebar';
  sidebar.setAttribute('aria-label', 'Quote Sidebar Drawer');
  sidebar.innerHTML = `
    <div class="qside-header">
      <div>
        <span class="qside-eyebrow">✦ KTECH QUOTATION DESK</span>
        <h2 id="qside-title">Your Quote Request</h2>
      </div>
      <button type="button" class="qside-close-btn" aria-label="Close Quote Sidebar" onclick="closeModals()">✕</button>
    </div>

    <div class="qside-tabs" role="tablist">
      <button type="button" class="qside-tab active" data-qtab="quote-list" onclick="switchQuoteSidebarTab('quote-list')">
        Separate Quote (<span id="qside-tab-count">0</span>)
      </button>
      <button type="button" class="qside-tab" data-qtab="bulk-quote" onclick="switchQuoteSidebarTab('bulk-quote')">
        Request Bulk Quote
      </button>
    </div>

    <div class="qside-body" id="qside-body">
      <!-- Tab 1: Separate Quote List (Cart) -->
      <div class="qside-pane" id="qside-pane-list">
        <div id="qside-items-container"></div>
        <div id="qside-list-summary" class="qside-summary" style="display:none;"></div>

        <form id="sidebar-separate-form" class="qside-form" style="display:none;">
          <div class="qside-form-title">Submit Selected Items for Separate Quote</div>
          <div class="qside-input-grid">
            <input name="customerName" placeholder="Your Full Name *" required autocomplete="name">
            <input name="phone" type="tel" inputmode="tel" placeholder="Mobile / WhatsApp *" required autocomplete="tel">
            <input name="companyName" placeholder="Company / Shop (Optional)" autocomplete="organization">
            <input name="email" type="email" inputmode="email" placeholder="Email Address (Optional)" autocomplete="email">
          </div>
          <textarea name="customizationNotes" placeholder="Delivery city or notes on sizing / delivery..." rows="2"></textarea>
          <label class="qside-attach-check" style="display:flex; align-items:flex-start; gap:7px; font-size:11.5px; color:#527175; line-height:1.4; cursor:pointer;">
            <input type="checkbox" name="consentAccepted" id="qside-sep-consent" required style="width:auto; margin-top:2px;">
            <span>I consent to KTECH processing my contact details under the <a href="/privacy-policy" target="_blank" style="color:var(--color-primary); text-decoration:underline;">Privacy Policy</a>.</span>
          </label>
          <input type="text" name="_hp" tabindex="-1" autocomplete="off" style="position:absolute; left:-9999px; opacity:0; height:0;" aria-hidden="true">
          <button type="submit" class="btn btn-primary qside-submit-btn" id="qside-sep-submit">Submit Separate Quote ↗</button>
        </form>
        <div class="form-status" id="qside-sep-status"></div>
      </div>

      <!-- Tab 2: Request Bulk Quote -->
      <div class="qside-pane" id="qside-pane-bulk" style="display:none;">
        <div id="qside-bulk-product-banner"></div>
        <form id="sidebar-bulk-form" class="qside-form">
          <div class="qside-form-title">Commercial &amp; Factory Bulk Enquiry</div>
          <div class="qside-input-grid">
            <input name="customerName" placeholder="Your Name / Contact *" required autocomplete="name">
            <input name="phone" type="tel" inputmode="tel" placeholder="Mobile / WhatsApp *" required autocomplete="tel">
            <input name="companyName" placeholder="Company / Business Name" autocomplete="organization">
            <input name="email" type="email" inputmode="email" placeholder="Official Email Address" autocomplete="email">
            <select name="customerType">
              <option value="Corporate">Corporate / Enterprise Gifting</option>
              <option value="Retailer">Retail Store / Dealer</option>
              <option value="Wholesale">Wholesale Distributor</option>
              <option value="Institution">Institution / Hospitality</option>
              <option value="Wedding">Wedding / Function Combo</option>
            </select>
            <input name="quantity" placeholder="Est. Bulk Qty (e.g. 50 pcs) *" required value="50 units">
          </div>
          <input name="product" id="qside-bulk-product-input" placeholder="Product(s) or Range Required *" required>
          <label class="qside-attach-check" id="qside-attach-cart-row" style="display:none;">
            <input type="checkbox" id="qside-attach-cart-cb" checked>
            <span id="qside-attach-cart-label">Also include my Separate Quote items</span>
          </label>
          <textarea name="customizationNotes" placeholder="Delivery destination, custom logo engraving, gift packaging needs... *" required rows="3"></textarea>
          <label class="qside-attach-check" style="display:flex; align-items:flex-start; gap:7px; font-size:11.5px; color:#527175; line-height:1.4; cursor:pointer;">
            <input type="checkbox" name="consentAccepted" id="qside-bulk-consent" required style="width:auto; margin-top:2px;">
            <span>I consent to KTECH processing my contact details under the <a href="/privacy-policy" target="_blank" style="color:var(--color-primary); text-decoration:underline;">Privacy Policy</a>.</span>
          </label>
          <input type="text" name="_hp" tabindex="-1" autocomplete="off" style="position:absolute; left:-9999px; opacity:0; height:0;" aria-hidden="true">
          <div class="qside-action-pair">
            <button type="submit" class="btn btn-primary qside-submit-btn" id="qside-bulk-submit">Request Bulk Quote ↗</button>
            <a href="${SITE_CONFIG.whatsappLink}" target="_blank" rel="noopener noreferrer" class="whatsapp-chat-link qside-wa-link">💬 WhatsApp Desk</a>
          </div>
        </form>
        <div class="form-status" id="qside-bulk-status"></div>
      </div>
    </div>
  `;
  document.body.appendChild(sidebar);

  wireSidebarFormSubmit('#sidebar-separate-form', '#qside-sep-status', '#qside-sep-submit', 'separate');
  wireSidebarFormSubmit('#sidebar-bulk-form', '#qside-bulk-status', '#qside-bulk-submit', 'bulk');
}

function wireSidebarFormSubmit(formSelector, statusSelector, btnSelector, mode) {
  const form = document.querySelector(formSelector);
  if (!form) return;
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const statusEl = document.querySelector(statusSelector);
    const submitBtn = document.querySelector(btnSelector);
    const fd = new FormData(form);
    const list = getQuoteList();
    const totals = getQuoteTotals(list);

    let productSummary = '';
    let quantityText = '';
    let structuredItems = [];
    let notes = fd.get('customizationNotes')?.toString().trim() || '';

    if (mode === 'separate') {
      structuredItems = list.map(it => ({
        id: it.prodId || it.id,
        name: it.name,
        variant: it.variant || '',
        qty: Number(it.qty) || 1,
        price: Number(it.price) || 0
      }));
      productSummary = list.map(it => `${it.name}${it.variant ? ' (' + it.variant + ')' : ''} × ${it.qty} (${window.formatPriceINR(it.price)} ea)`).join(' | ');
      quantityText = `${totals.totalQty} units across ${totals.uniqueCount} items (Est. ${window.formatPriceINR(totals.estAmount)})`;
      if (!productSummary) {
        statusEl.className = 'form-status show error';
        statusEl.textContent = 'Please add at least one product to your Separate Quote list first.';
        return;
      }
    } else {
      const bulkProd = fd.get('product')?.toString().trim() || '';
      const bulkQty = fd.get('quantity')?.toString().trim() || '50 units';
      const attachCart = document.getElementById('qside-attach-cart-cb')?.checked && list.length > 0;
      structuredItems = attachCart
        ? list.map(it => ({
            id: it.prodId || it.id,
            name: it.name,
            variant: it.variant || '',
            qty: Number(it.qty) || 1,
            price: Number(it.price) || 0
          }))
        : (bulkProd ? [{ name: bulkProd, variant: activeBulkPresetProduct?.selectedVariant || '', qty: bulkQty, price: Number(activeBulkPresetProduct?.price) || 0 }] : []);
      const cartText = attachCart
        ? ' || Cart Items: ' + list.map(it => `${it.name}${it.variant ? ' (' + it.variant + ')' : ''} × ${it.qty}`).join(', ')
        : '';
      productSummary = bulkProd + cartText;
      quantityText = bulkQty;
    }

    statusEl.className = 'form-status show loading';
    statusEl.textContent = 'Submitting your quote request to KTECH commercial desk...';
    if (submitBtn) submitBtn.disabled = true;

    try {
      const consentChecked = Boolean(form.querySelector('input[name="consentAccepted"]')?.checked);
      const payload = {
        customerName: fd.get('customerName')?.toString().trim(),
        phone: fd.get('phone')?.toString().trim(),
        companyName: fd.get('companyName')?.toString().trim(),
        email: fd.get('email')?.toString().trim(),
        customerType: fd.get('customerType')?.toString().trim() || (mode === 'separate' ? 'Separate Quote' : 'Corporate'),
        productId: productSummary,
        product: productSummary,
        items: structuredItems,
        quantity: quantityText,
        customizationNotes: notes || `${mode === 'separate' ? 'Separate Product Quote' : 'Bulk Commercial Quote'} submitted via Right Sidebar`,
        consentAccepted: consentChecked,
        privacyVersion: '2026-12-v2',
        _hp: fd.get('_hp')?.toString().trim() || ''
      };

      const res = await fetch('/api/quotes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();

      if (res.ok && data.success) {
        statusEl.className = 'form-status show success';
        statusEl.innerHTML = `
          <div>✓ Request received! <span class="ref-badge">Ref: ${escHtml(data.referenceId)}</span></div>
          <div style="margin-top:5px; font-size:12px;">Our commercial desk will share pricing shortly.</div>
          <a href="${escHtml(data.whatsappUrl)}" target="_blank" rel="noopener noreferrer" class="whatsapp-chat-link" style="margin-top:8px;">💬 Send Reference via WhatsApp ↗</a>
        `;
        form.reset();
        if (mode === 'separate') {
          clearQuoteList();
        }
      } else {
        throw new Error(data.error || 'Failed to submit quote request.');
      }
    } catch (err) {
      statusEl.className = 'form-status show error';
      statusEl.textContent = err.message || 'Unable to connect right now. Call +91 77088 78603 or use WhatsApp.';
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
}

window.switchQuoteSidebarTab = function(tab) {
  activeSidebarTab = tab === 'bulk-quote' ? 'bulk-quote' : 'quote-list';
  ensureQuoteSidebarDOM();
  document.querySelectorAll('.qside-tab').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-qtab') === activeSidebarTab);
  });
  const listPane = document.getElementById('qside-pane-list');
  const bulkPane = document.getElementById('qside-pane-bulk');
  if (listPane) listPane.style.display = activeSidebarTab === 'quote-list' ? 'block' : 'none';
  if (bulkPane) bulkPane.style.display = activeSidebarTab === 'bulk-quote' ? 'block' : 'none';
  renderQuoteSidebarBody();
};

function renderQuoteSidebarBody() {
  const list = getQuoteList();
  const totals = getQuoteTotals(list);
  const tabCount = document.getElementById('qside-tab-count');
  if (tabCount) tabCount.textContent = String(totals.uniqueCount);

  const itemsBox = document.getElementById('qside-items-container');
  const summaryBox = document.getElementById('qside-list-summary');
  const sepForm = document.getElementById('sidebar-separate-form');

  if (itemsBox && summaryBox && sepForm) {
    if (list.length === 0) {
      itemsBox.innerHTML = `
        <div class="qside-empty">
          <div class="qside-empty-icon">🛍</div>
          <h3>Your Separate Quote List is Empty</h3>
          <p>Click <strong>+ Add to Quote</strong> on any product card to compile items here and request one consolidated quotation.</p>
          <a href="/products" class="btn btn-primary btn-small" onclick="closeModals()">Browse Products ↗</a>
        </div>
      `;
      summaryBox.style.display = 'none';
      sepForm.style.display = 'none';
    } else {
      itemsBox.innerHTML = list.map((it, idx) => {
        const linePrice = (Number(it.price) || 0) * (Number(it.qty) || 1);
        const imgUrl = window.normalizeImg ? window.normalizeImg(it.image) : it.image;
        const itemHref = window.getProductUrl ? window.getProductUrl(it) : '/products';
        return `
          <div class="qside-item">
            <img src="${imgUrl}" alt="${escHtml(it.name)}" class="qside-item-img">
            <div class="qside-item-info">
              <a href="${itemHref}" class="qside-item-name">${escHtml(it.name)}${it.variant ? ` <span class="qside-item-variant">(${escHtml(it.variant)})</span>` : ''}</a>
              <div class="qside-item-unit">${window.formatPriceINR(it.price)} / unit</div>
              <div class="qside-item-controls">
                <div class="qside-stepper">
                  <button type="button" aria-label="Decrease quantity" onclick="updateQuoteItemQty(${idx}, -1)">−</button>
                  <input type="number" min="1" value="${it.qty}" aria-label="Quantity" onchange="setQuoteItemQty(${idx}, this.value)">
                  <button type="button" aria-label="Increase quantity" onclick="updateQuoteItemQty(${idx}, 1)">+</button>
                </div>
                <strong class="qside-line-total">${window.formatPriceINR(linePrice)}</strong>
              </div>
            </div>
            <button type="button" class="qside-remove-btn" aria-label="Remove item" onclick="removeQuoteItem(${idx})">✕</button>
          </div>
        `;
      }).join('');

      summaryBox.style.display = 'block';
      summaryBox.innerHTML = `
        <div class="qside-sum-row"><span>Products Selected</span><strong>${totals.uniqueCount}</strong></div>
        <div class="qside-sum-row"><span>Total Units</span><strong>${totals.totalQty}</strong></div>
        <div class="qside-sum-row qside-sum-total">
          <span>Estimated Catalogue Total</span>
          <strong>${window.formatPriceINR(totals.estAmount)}</strong>
        </div>
        <div style="text-align:right; margin-top:6px;">
          <button type="button" class="qside-clear-btn" onclick="clearQuoteList()">Clear Quote List</button>
        </div>
      `;
      sepForm.style.display = 'flex';
    }
  }

  // Update Bulk tab attach-cart checkbox & product banner
  const attachRow = document.getElementById('qside-attach-cart-row');
  const attachLabel = document.getElementById('qside-attach-cart-label');
  if (attachRow && attachLabel) {
    attachRow.style.display = totals.uniqueCount > 0 ? 'flex' : 'none';
    attachLabel.textContent = `Include my ${totals.uniqueCount} Separate Quote item(s) (${totals.totalQty} units)`;
  }

  const bulkBanner = document.getElementById('qside-bulk-product-banner');
  if (bulkBanner) {
    if (activeBulkPresetProduct && activeBulkPresetProduct.name) {
      const hasPrice = Number(activeBulkPresetProduct.price) > 0;
      const displayPresetName = activeBulkPresetProduct.displayName ||
        (activeBulkPresetProduct.selectedVariant ? `${activeBulkPresetProduct.name} (${activeBulkPresetProduct.selectedVariant})` : activeBulkPresetProduct.name);
      bulkBanner.innerHTML = `
        <div class="qside-preset-banner">
          ${activeBulkPresetProduct.image ? `<img src="${window.normalizeImg(activeBulkPresetProduct.image)}" alt="${escHtml(displayPresetName)}">` : ''}
          <div>
            <small>SELECTED FOR BULK QUOTE</small>
            <strong>${escHtml(displayPresetName)}</strong>
            ${hasPrice ? `<span>Unit Rate: ${window.formatPriceINR(activeBulkPresetProduct.price)} · Bulk discounts apply on 25+ units</span>` : ''}
          </div>
        </div>
      `;
    } else {
      bulkBanner.innerHTML = '';
    }
  }
}

window.openQuoteSidebar = function(tab = 'quote-list', presetProduct = null) {
  const toast = document.getElementById('ktech-quote-toast');
  if (toast) toast.classList.remove('show');
  ensureQuoteSidebarDOM();
  if (presetProduct) {
    activeBulkPresetProduct = presetProduct;
    const bulkInput = document.getElementById('qside-bulk-product-input');
    const displayPresetName = presetProduct.displayName ||
      (presetProduct.selectedVariant ? `${presetProduct.name} (${presetProduct.selectedVariant})` : presetProduct.name);
    if (bulkInput && displayPresetName) {
      bulkInput.value = displayPresetName;
    }
  }
  switchQuoteSidebarTab(tab);

  const sidebar = document.getElementById('ktech-quote-sidebar');
  const backdrop = document.getElementById('ktech-quote-backdrop');
  if (sidebar) sidebar.classList.add('open');
  if (backdrop) backdrop.classList.add('open');
  document.body.style.overflow = 'hidden';
};

// Backward-compatible wrapper so all existing openQuoteModal(...) calls open the Right Quote Sidebar
function openQuoteModal(productName = '') {
  const preset = typeof productName === 'string'
    ? (productName ? { name: productName } : null)
    : productName;
  openQuoteSidebar('bulk-quote', preset);
}

// Helper: Close all modals & right sidebar
function closeModals() {
  document.querySelectorAll('.ktech-modal-backdrop').forEach(m => m.classList.remove('open'));
  const sidebar = document.getElementById('ktech-quote-sidebar');
  const backdrop = document.getElementById('ktech-quote-backdrop');
  if (sidebar) sidebar.classList.remove('open');
  if (backdrop) backdrop.classList.remove('open');
  const searchBackdrop = document.getElementById('ktech-search-backdrop');
  if (searchBackdrop) searchBackdrop.classList.remove('open');
  const filterBackdrop = document.getElementById('ktech-filter-backdrop');
  if (filterBackdrop) filterBackdrop.classList.remove('open');
  document.body.classList.remove('mobile-nav-locked');
  document.body.style.overflow = '';
}

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeModals();
});

// Pre-fill contact form with specific enquiry
function selectProductForEnquiry(productName) {
  const form = document.querySelector('#contact-page-form, #contact-form');
  const subjectInput = form?.querySelector('input[name="subject"]');
  const messageInput = form?.querySelector('textarea[name="message"]');
  const nameInput = form?.querySelector('input[name="name"]');

  if (subjectInput) {
    subjectInput.value = `Enquiry: ${productName}`;
    subjectInput.classList.add('highlight-field');
    setTimeout(() => subjectInput.classList.remove('highlight-field'), 1800);
  }

  const contactSection = form ? form.closest('section') : null;
  if (contactSection) {
    contactSection.scrollIntoView({ behavior: 'smooth' });
    setTimeout(() => {
      if (nameInput && !nameInput.value) {
        nameInput.focus();
      } else if (messageInput) {
        messageInput.focus();
      }
    }, 600);
  } else {
    openQuoteSidebar('bulk-quote', { name: productName });
  }
}

// Render Category / Product Cards
function renderCards(target, items) {
  const el = document.getElementById(target);
  if (!el) return;
  el.innerHTML = items
    .map(
      ([name, img, slug]) => {
        const imgSrc = escHtml(window.normalizeImg(img, '/Images/categories/Cookware.png'));
        const safeName = escHtml(name);
        const safeHref = slug ? `/categories/${encodeURIComponent(slug)}` : '/products';
        return `
      <article class="category-card" data-category="${safeName}" style="overflow:hidden; min-width:0; display:flex; flex-direction:column;">
        <a href="${safeHref}" style="display:block;">
          <img loading="lazy" src="${imgSrc}" alt="${safeName}">
        </a>
        <div class="card-bottom" style="display:flex; justify-content:space-between; align-items:center; gap:8px; width:100%; box-sizing:border-box; min-width:0; padding:12px 6px 4px;">
          <h3 style="margin:0; font-size:14px; line-height:1.35; white-space:normal; overflow-wrap:break-word; word-wrap:break-word; flex:1; min-width:0;">
            <a href="${safeHref}" style="white-space:normal!important; overflow-wrap:break-word; word-wrap:break-word; word-break:normal; line-height:1.35; display:block; color:var(--color-heading); font-size:14px;">${safeName}</a>
          </h3>
          <a href="#contact" class="enquire-card-link" data-item="${safeName}" style="white-space:nowrap!important; flex-shrink:0;" aria-label="Enquire about ${safeName}">Enquire ↗</a>
        </div>
      </article>`;
      }
    )
    .join('');
}

// Rich Category Metadata for Mega-Menu Details & Spotlight Card
const megaCategoryDetails = {
  'cookware': {
    desc: 'Heavy-gauge food-grade SS 304 pots, pressure cookers, granite non-stick pans, and everyday cooking vessels.',
    badge: 'SIGNATURE STEEL RANGE',
    sub: 'SS 304 Grade · Induction & Gas Ready'
  },
  'tri-ply-cookware': {
    desc: '3-layer bonded construction pairing SS 304 interior, aluminium heat core, and induction base for rapid uniform heating.',
    badge: 'CHEF GRADE 3-PLY',
    sub: 'Zero Hotspots · 5–10 Year Warranty'
  },
  'lpg-gas-stoves': {
    desc: 'ISI-certified 2, 3, and 4 burner gas stoves featuring 7mm toughened glass tops and heavy tri-pin forged brass burners.',
    badge: 'ISI CERTIFIED',
    sub: 'Forged Brass Burners · High Thermal Efficiency'
  },
  'electrical-appliances': {
    desc: 'High-torque 750W–1000W pure copper motor mixer grinders, 2000W induction cooktops, and cordless electric kettles.',
    badge: 'COPPER MOTOR & SMART APPLIANCES',
    sub: 'Heavy Gauge Jars · Overload Protection'
  },
  'dinner-sets': {
    desc: 'Mirror-finished heavy gauge stainless steel family dinner sets, royal thalis, and celebratory housewarming gift boxes.',
    badge: 'FAMILY & GIFTING',
    sub: '24 to 51 Piece Services · Rust-Proof Steel'
  },
  'drinkware': {
    desc: 'Vacuum insulated 24-hour thermal flasks, BPA-free SS water bottles, and mirror-finish South Indian steel tumblers.',
    badge: '24H HOT & COLD',
    sub: 'Copper Vacuum Insulated · SS 304 Interior'
  },
  'insulated-hot-boxes': {
    desc: 'Double-wall PUF insulated hotpot casseroles and SS 304 food warmers engineered to keep meals steaming hot for hours.',
    badge: 'THERMAL RETENTION',
    sub: 'Twist-Lock Lid · 6+ Hours Hot Hold'
  },
  'insulated-lunch-boxes': {
    desc: 'Spill-proof multi-tier insulated stainless steel office tiffins, school lunch carriers, and insulated meal boxes.',
    badge: 'LEAKPROOF TIFFINS',
    sub: '2 to 4 Tier Carriers · Keeps Meals Warm'
  },
  'storage-containers': {
    desc: 'Airtight food-grade stainless steel canisters, see-through pantry jars, masala boxes, and dry-food storage sets.',
    badge: 'AIRTIGHT FRESHNESS',
    sub: 'Silicone Gasket Seal · SS 304 Pantry Jars'
  },
  'stainless-steel-combo-sets': {
    desc: 'Curated multi-piece stainless steel cookware combo sets, wedding return gifts, and factory-direct festive hampers.',
    badge: 'CURATED COMBOS & GIFTING',
    sub: '50+ MOQ Logo Branding · Gift Ready Boxes'
  }
};

let cachedMegaCategories = defaultCategories.map(([name, img, slug], idx) => ({
  num: String(idx + 1).padStart(2, '0'),
  name,
  image: img,
  slug,
  ...(megaCategoryDetails[slug] || {
    desc: 'Explore KTECH retail and bulk kitchenware essentials crafted for modern homes.',
    badge: 'RETAIL & BULK READY',
    sub: 'Direct Factory & Wholesale Desk'
  })
}));

function buildMegaMenuMarkup(categoriesList) {
  const first = categoriesList[0];
  return `
    <div class="mega-menu-grid">
      <div class="mega-details-col">
        <div>
          <span class="mega-eyebrow" id="mega-eyebrow">${first.num} · KTECH COLLECTION</span>
          <h3 class="mega-title" id="mega-title">${first.name}</h3>
          <p class="mega-desc" id="mega-desc">${first.desc}</p>
        </div>
        <div class="mega-details-footer">
          <a href="/categories/${first.slug}" class="mega-cta-link" id="mega-cta-link">
            <span>Explore ${first.name}</span>
            <span>→</span>
          </a>
          <a href="/categories" class="mega-all-link">Browse All ${categoriesList.length} Categories ↗</a>
        </div>
      </div>

      <div class="mega-list-col">
        <div class="mega-list-header">
          <span>BROWSE CATEGORIES (${categoriesList.length})</span>
          <small>Hover category for details</small>
        </div>
        <div class="mega-cat-grid" id="mega-cat-grid">
          ${categoriesList.map((cat, idx) => `
            <a href="/categories/${cat.slug}" class="mega-cat-item ${idx === 0 ? 'is-active' : ''}" data-mega-idx="${idx}">
              <span class="mega-num">${cat.num}</span>
              <span class="mega-name">${cat.name}</span>
            </a>
          `).join('')}
        </div>
      </div>

      <div class="mega-spotlight-col">
        <a href="/categories/${first.slug}" class="mega-spotlight-card" id="mega-spotlight-card">
          <div class="mega-spotlight-img-box">
            <img id="mega-spotlight-img" src="${window.normalizeImg(first.image)}" alt="${first.name}">
          </div>
          <div class="mega-spotlight-meta">
            <span class="mega-spotlight-badge" id="mega-spotlight-badge">${first.badge}</span>
            <strong id="mega-spotlight-title">${first.name}</strong>
            <small id="mega-spotlight-sub">${first.sub}</small>
          </div>
        </a>
      </div>
    </div>
  `;
}

function wireMegaMenuInteractions(dropdownEl, categoriesList) {
  const eyebrow = dropdownEl.querySelector('#mega-eyebrow');
  const title = dropdownEl.querySelector('#mega-title');
  const desc = dropdownEl.querySelector('#mega-desc');
  const cta = dropdownEl.querySelector('#mega-cta-link');
  const card = dropdownEl.querySelector('#mega-spotlight-card');
  const img = dropdownEl.querySelector('#mega-spotlight-img');
  const badge = dropdownEl.querySelector('#mega-spotlight-badge');
  const sTitle = dropdownEl.querySelector('#mega-spotlight-title');
  const sSub = dropdownEl.querySelector('#mega-spotlight-sub');
  const items = dropdownEl.querySelectorAll('.mega-cat-item');

  function activateItem(idx) {
    const cat = categoriesList[idx];
    if (!cat) return;
    items.forEach((el, i) => el.classList.toggle('is-active', i === idx));
    if (eyebrow) eyebrow.textContent = `${cat.num} · KTECH COLLECTION`;
    if (title) title.textContent = cat.name;
    if (desc) desc.textContent = cat.desc;
    if (cta) {
      cta.href = `/categories/${cat.slug}`;
      cta.innerHTML = `<span>Explore ${cat.name}</span><span>→</span>`;
    }
    if (card) card.href = `/categories/${cat.slug}`;
    if (img) {
      img.src = window.normalizeImg(cat.image);
      img.alt = cat.name;
    }
    if (badge) badge.textContent = cat.product_count ? `${cat.product_count} MODEL(S) · ${cat.badge}` : cat.badge;
    if (sTitle) sTitle.textContent = cat.name;
    if (sSub) sSub.textContent = cat.sub;
  }

  items.forEach((item, idx) => {
    item.addEventListener('mouseenter', () => activateItem(idx));
    item.addEventListener('focus', () => activateItem(idx));
  });
}

let cachedSearchCatalogue = null;

window.fetchKtechCategoriesData = function () {
  if (!window.__ktechCategoriesFetchPromise) {
    window.__ktechCategoriesFetchPromise = fetch('/api/categories')
      .then(r => r.json())
      .catch(err => {
        window.__ktechCategoriesFetchPromise = null;
        throw err;
      });
  }
  return window.__ktechCategoriesFetchPromise;
};

async function fetchSearchCatalogue() {
  if (cachedSearchCatalogue) return cachedSearchCatalogue;
  try {
    const [pRes, cData] = await Promise.all([
      fetch('/api/products'),
      window.fetchKtechCategoriesData()
    ]);
    const pData = await pRes.json();
    cachedSearchCatalogue = {
      products: (pData.success && Array.isArray(pData.products)) ? pData.products : [],
      categories: (cData.success && Array.isArray(cData.categories)) ? cData.categories : []
    };
  } catch (_) {
    cachedSearchCatalogue = { products: [], categories: [] };
  }
  return cachedSearchCatalogue;
}

function renderHeaderSearchResults(queryText = '') {
  const resultsBox = document.getElementById('ktech-search-results');
  const viewAllBtn = document.getElementById('ktech-search-view-all');
  if (!resultsBox || !cachedSearchCatalogue) return;

  const q = String(queryText || '').trim().toLowerCase();
  if (viewAllBtn) {
    viewAllBtn.href = q ? `/products?search=${encodeURIComponent(queryText.trim())}` : '/products';
    viewAllBtn.textContent = q ? `View all results for "${queryText.trim()}" ↗` : 'Browse Full Product Catalogue ↗';
  }

  const matchedCats = cachedSearchCatalogue.categories.filter(c =>
    !q || String(c.name || '').toLowerCase().includes(q)
  ).slice(0, q ? 4 : 6);

  const matchedProds = cachedSearchCatalogue.products.filter(p =>
    !q ||
    String(p.name || '').toLowerCase().includes(q) ||
    String(p.brand || '').toLowerCase().includes(q) ||
    String(p.category_name || '').toLowerCase().includes(q) ||
    String(p.short_description || '').toLowerCase().includes(q)
  ).slice(0, 6);

  let html = '';
  if (matchedCats.length > 0) {
    html += `
      <div class="ksearch-group-label">${q ? 'Matching Categories' : 'Popular Categories'}</div>
      <div class="ksearch-cats-row">
        ${matchedCats.map(c => `<a href="/categories/${encodeURIComponent(c.slug)}" class="ksearch-cat-pill" onclick="closeHeaderSearch()">${escHtml(c.name)}</a>`).join('')}
      </div>
    `;
  }

  if (matchedProds.length > 0) {
    html += `
      <div class="ksearch-group-label" style="margin-top:12px;">${q ? 'Matching Products' : 'Popular KTECH Products'}</div>
      <div class="ksearch-prod-list">
        ${matchedProds.map(p => {
          const url = window.getProductUrl ? window.getProductUrl(p) : '/products';
          const img = window.normalizeImg ? window.normalizeImg(p.image) : p.image;
          return `
            <a href="${url}" class="ksearch-prod-item" onclick="closeHeaderSearch()">
              <img src="${img}" alt="${escHtml(p.name)}" class="ksearch-prod-thumb">
              <div class="ksearch-prod-meta">
                <strong>${escHtml(p.name)}</strong>
                <span>${escHtml(p.category_name || 'KTECH Original')}</span>
              </div>
              <span class="ksearch-prod-price">${window.formatPriceINR ? window.formatPriceINR(p.price) : ('₹' + Number(p.price || 0).toLocaleString('en-IN'))}</span>
            </a>
          `;
        }).join('')}
      </div>
    `;
  }

  if (!matchedCats.length && !matchedProds.length) {
    html = `<div class="ksearch-empty">No matching products found for "<strong>${escHtml(queryText)}</strong>". Try searching "Cooker", "Mixer", "Stove", or "Kettle".</div>`;
  }

  resultsBox.innerHTML = html;
}

window.openHeaderSearch = async function() {
  let backdrop = document.getElementById('ktech-search-backdrop');
  if (!backdrop) {
    backdrop = document.createElement('div');
    backdrop.id = 'ktech-search-backdrop';
    backdrop.className = 'ktech-search-backdrop';
    backdrop.onclick = e => {
      if (e.target === backdrop) closeHeaderSearch();
    };
    backdrop.innerHTML = `
      <div class="ktech-search-modal" role="dialog" aria-modal="true" aria-label="Search KTECH Catalogue">
        <form id="ktech-header-search-form" class="ktech-search-form">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
          </svg>
          <input type="search" id="ktech-header-search-input" placeholder="Search pressure cookers, mixer grinders, gas stoves, cookware..." autocomplete="off">
          <button type="button" class="ktech-search-close" aria-label="Close Search" onclick="closeHeaderSearch()">✕</button>
        </form>
        <div id="ktech-search-results" class="ktech-search-results">
          <div class="ksearch-empty">Loading KTECH catalogue...</div>
        </div>
        <div class="ktech-search-footer">
          <a href="/products" id="ktech-search-view-all" class="ktech-search-view-all" onclick="closeHeaderSearch()">Browse Full Product Catalogue ↗</a>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    const inputEl = document.getElementById('ktech-header-search-input');
    inputEl?.addEventListener('input', e => renderHeaderSearchResults(e.target.value));
    document.getElementById('ktech-header-search-form')?.addEventListener('submit', e => {
      e.preventDefault();
      const q = inputEl?.value.trim() || '';
      closeHeaderSearch();
      window.location.href = q ? `/products?search=${encodeURIComponent(q)}` : '/products';
    });
  }

  backdrop.classList.add('open');
  document.body.style.overflow = 'hidden';
  setTimeout(() => document.getElementById('ktech-header-search-input')?.focus(), 60);
  await fetchSearchCatalogue();
  renderHeaderSearchResults(document.getElementById('ktech-header-search-input')?.value || '');
};

window.closeHeaderSearch = function() {
  const backdrop = document.getElementById('ktech-search-backdrop');
  if (backdrop) backdrop.classList.remove('open');
  document.body.style.overflow = '';
};

// Enhance Header with Categories Mega-Menu, Search Icon, Quote Sidebar Trigger & Active Links
function enhanceHeader() {
  const currentPath = window.location.pathname.toLowerCase();
  document.querySelectorAll('.nav-links a').forEach(a => {
    const href = a.getAttribute('href')?.toLowerCase();
    if (href === currentPath || (currentPath === '/' && (href === 'index.html' || href === '/'))) {
      a.classList.add('active');
    }
  });

  // Add Search Icon Button + Quote Cart Bag Pill in Desktop Navbar Actions
  const navActions = document.querySelector('.site-header .nav-actions');
  if (navActions && !document.getElementById('nav-quote-bag-btn')) {
    const bagBtn = document.createElement('button');
    bagBtn.type = 'button';
    bagBtn.id = 'nav-quote-bag-btn';
    bagBtn.className = 'nav-quote-bag-btn';
    bagBtn.setAttribute('aria-label', 'Open Separate Quote Sidebar');
    bagBtn.onclick = () => openQuoteSidebar('quote-list');
    bagBtn.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/>
        <line x1="3" y1="6" x2="21" y2="6"/>
        <path d="M16 10a4 4 0 0 1-8 0"/>
      </svg>
      <span>Quote</span>
      <span class="nav-quote-bag-pill" id="nav-quote-bag-count">0</span>
    `;
    navActions.insertBefore(bagBtn, navActions.firstChild);
  }

  if (navActions && !document.getElementById('nav-search-btn')) {
    const searchBtn = document.createElement('button');
    searchBtn.type = 'button';
    searchBtn.id = 'nav-search-btn';
    searchBtn.className = 'nav-search-icon-btn';
    searchBtn.setAttribute('aria-label', 'Search Products');
    searchBtn.title = 'Search KTECH Products';
    searchBtn.onclick = openHeaderSearch;
    searchBtn.innerHTML = `
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="11" cy="11" r="8"/>
        <line x1="21" y1="21" x2="16.65" y2="16.65"/>
      </svg>
    `;
    navActions.insertBefore(searchBtn, navActions.firstChild);
  }

  // Add Desktop Categories Mega-Menu if not present
  const catLink = document.querySelector('.nav-links a[href="products.html"], .nav-links a[href="/products"], .nav-links a[href="/categories"]');
  if (catLink && !catLink.parentElement.classList.contains('nav-dropdown')) {
    const wrapper = document.createElement('div');
    wrapper.className = 'nav-dropdown';
    catLink.parentNode.insertBefore(wrapper, catLink);
    wrapper.appendChild(catLink);

    catLink.className = 'nav-dropdown-toggle' + (catLink.classList.contains('active') ? ' active' : '');
    catLink.innerHTML = `${catLink.textContent}`;

    const dropdown = document.createElement('div');
    dropdown.className = 'nav-dropdown-menu ktech-mega-menu';
    dropdown.innerHTML = buildMegaMenuMarkup(cachedMegaCategories);
    wrapper.appendChild(dropdown);
    wireMegaMenuInteractions(dropdown, cachedMegaCategories);

    // Keep desktop Categories mega-menu open for 1 extra second after pointer leaves
    let hoverCloseTimer = null;
    const openMegaMenu = () => {
      if (hoverCloseTimer) {
        clearTimeout(hoverCloseTimer);
        hoverCloseTimer = null;
      }
      wrapper.classList.add('is-open');
    };
    const scheduleCloseMegaMenu = () => {
      if (hoverCloseTimer) clearTimeout(hoverCloseTimer);
      hoverCloseTimer = setTimeout(() => {
        wrapper.classList.remove('is-open');
        hoverCloseTimer = null;
      }, 1000);
    };
    const closeMegaMenuNow = () => {
      if (hoverCloseTimer) {
        clearTimeout(hoverCloseTimer);
        hoverCloseTimer = null;
      }
      wrapper.classList.remove('is-open');
    };

    wrapper.addEventListener('mouseenter', openMegaMenu);
    wrapper.addEventListener('mouseleave', scheduleCloseMegaMenu);
    dropdown.addEventListener('mouseenter', openMegaMenu);

    if (!window.__ktechMegaMenuDocBound) {
      window.__ktechMegaMenuDocBound = true;
      document.addEventListener('pointerdown', ev => {
        const openDrop = document.querySelector('.nav-dropdown.is-open');
        if (openDrop && !openDrop.contains(ev.target)) {
          if (typeof openDrop.__closeMegaMenuNow === 'function') openDrop.__closeMegaMenuNow();
          else openDrop.classList.remove('is-open');
        }
      });
      document.addEventListener('keydown', ev => {
        if (ev.key === 'Escape') {
          const openDrop = document.querySelector('.nav-dropdown.is-open');
          if (openDrop) {
            if (typeof openDrop.__closeMegaMenuNow === 'function') openDrop.__closeMegaMenuNow();
            else openDrop.classList.remove('is-open');
            if (openDrop.contains(document.activeElement) && typeof document.activeElement.blur === 'function') {
              document.activeElement.blur();
            }
          }
        }
      });
    }
    wrapper.__closeMegaMenuNow = closeMegaMenuNow;
  }
}

// Initialise Card Grids
renderCards('home-categories', defaultCategories);
renderCards('product-category-grid', defaultCategories);

// Try loading live categories from Turso / SQLite /api/categories (deduplicated per page load)
(window.fetchKtechCategoriesData ? window.fetchKtechCategoriesData() : fetch('/api/categories').then(res => res.json()))
  .then(data => {
    if (data.success && data.categories?.length > 0) {
      const liveItems = data.categories.map(c => [c.name, c.image, c.slug]);
      renderCards('home-categories', liveItems);
      renderCards('product-category-grid', liveItems);

      cachedMegaCategories = data.categories.map((c, idx) => {
        const meta = megaCategoryDetails[c.slug] || {};
        return {
          num: String(idx + 1).padStart(2, '0'),
          name: c.name,
          image: c.image,
          slug: c.slug,
          desc: c.description || meta.desc || 'Explore KTECH quality home and kitchen essentials.',
          badge: meta.badge || 'KTECH OFFICIAL RANGE',
          sub: meta.sub || 'Retail & Bulk Supply Available',
          product_count: c.product_count
        };
      });
      const existingMega = document.querySelector('.nav-dropdown-menu.ktech-mega-menu');
      if (existingMega) {
        existingMega.innerHTML = buildMegaMenuMarkup(cachedMegaCategories);
        wireMegaMenuInteractions(existingMega, cachedMegaCategories);
      }
    }
  })
  .catch(err => console.log('Serving default catalogue data'));

// Click Handler: Enquiry Links & CTA triggers
document.addEventListener('click', e => {
  const link = e.target.closest('.enquire-card-link');
  if (link) {
    e.preventDefault();
    const itemName = link.getAttribute('data-item') || 'Product';
    selectProductForEnquiry(itemName);
  }

  // Handle CTA buttons -> open Right-Side Quote Sidebar cleanly
  const btn = e.target.closest('a');
  if (btn) {
    const text = btn.textContent.trim().toLowerCase();
    if (text.includes('request quote') || text.includes('get bulk quote') || text.includes('bulk quote') || text.includes('bulk quotation')) {
      if (btn.getAttribute('href') === '#contact' || btn.getAttribute('href') === '/request-quote') {
        e.preventDefault();
        openQuoteSidebar('bulk-quote', { name: 'Bulk & Corporate Quotation' });
      }
    } else if (text.includes('request catalogue') || text.includes('request corporate catalogue')) {
      if (btn.getAttribute('href') === '#contact' || btn.getAttribute('href') === '/request-quote') {
        e.preventDefault();
        openQuoteSidebar('bulk-quote', { name: 'KTECH Product Catalogue & Price List' });
      }
    }
  }
});

// ==========================================================================
// MOBILE APP DRAWER NAVIGATION (Independent Drawer - Zero Desktop Side-Effects)
// ==========================================================================
function initMobileDrawer() {
  const menuToggle = document.querySelector('.menu-toggle');
  const siteHeader = document.querySelector('.site-header .nav');

  // Clean up any previously injected elements in .nav-links if present
  document.querySelectorAll('.nav-links .nav-drawer-top, .nav-links .nav-drawer-contact-bar, .nav-links .nav-drawer-actions').forEach(el => el.remove());

  // 1. Place Hamburger Menu toggle on the left (before .logo) and group right-side mobile actions (Quote Bag + WhatsApp)
  let mobileActions = siteHeader ? siteHeader.querySelector('.mobile-header-actions') : null;
  if (siteHeader && menuToggle && !mobileActions) {
    const logoEl = siteHeader.querySelector('.logo');
    if (logoEl && logoEl.parentNode === siteHeader) {
      siteHeader.insertBefore(menuToggle, logoEl);
    }

    mobileActions = document.createElement('div');
    mobileActions.className = 'mobile-header-actions';

    const mobSearchBtn = document.createElement('button');
    mobSearchBtn.type = 'button';
    mobSearchBtn.className = 'nav-header-search-btn';
    mobSearchBtn.setAttribute('aria-label', 'Search Products');
    mobSearchBtn.onclick = openHeaderSearch;
    mobSearchBtn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" style="width:17px;height:17px;">
        <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
      </svg>
    `;
    mobileActions.appendChild(mobSearchBtn);

    const qBagBtn = document.createElement('button');
    qBagBtn.type = 'button';
    qBagBtn.className = 'nav-header-quote-btn';
    qBagBtn.setAttribute('aria-label', 'Open Separate Quote Cart');
    qBagBtn.onclick = () => openQuoteSidebar('quote-list');
    qBagBtn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:18px;height:18px;">
        <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/>
        <line x1="3" y1="6" x2="21" y2="6"/>
        <path d="M16 10a4 4 0 0 1-8 0"/>
      </svg>
      <span class="quote-count-badge" style="display:none;">0</span>
    `;
    mobileActions.appendChild(qBagBtn);

    const waBtn = document.createElement('a');
    waBtn.href = `${SITE_CONFIG.whatsappLink}?text=${encodeURIComponent('Hi KTECH, I am interested in your products and would like details.')}`;
    waBtn.target = '_blank';
    waBtn.rel = 'noopener noreferrer';
    waBtn.className = 'nav-header-quick-wa';
    waBtn.setAttribute('aria-label', 'Chat on WhatsApp');
    waBtn.innerHTML = `
      <svg viewBox="0 0 24 24">
        <path d="M12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2zm.01 18.06c-1.49 0-2.94-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.03 8.03 0 0 1-1.24-4.29c0-4.47 3.64-8.11 8.12-8.11 2.17 0 4.21.85 5.74 2.38a8.08 8.08 0 0 1 2.38 5.73c-.01 4.47-3.65 8.05-8.21 8.05z"/>
      </svg>
    `;
    mobileActions.appendChild(waBtn);
    siteHeader.appendChild(mobileActions);
  }

  // 2. Create Drawer Backdrop if not present
  let backdrop = document.getElementById('nav-drawer-backdrop');
  if (!backdrop) {
    backdrop = document.createElement('div');
    backdrop.id = 'nav-drawer-backdrop';
    backdrop.className = 'nav-drawer-backdrop';
    document.body.appendChild(backdrop);
  }

  // 3. Create Independent Mobile Drawer (Appended to body, NEVER touching .nav-links)
  let drawer = document.getElementById('ktech-mobile-drawer');
  if (!drawer) {
    drawer = document.createElement('aside');
    drawer.id = 'ktech-mobile-drawer';
    drawer.className = 'ktech-mobile-drawer';
    drawer.setAttribute('aria-label', 'Mobile Navigation Drawer');

    const currentPath = window.location.pathname.toLowerCase();
    const isHome = currentPath === '/' || currentPath === '/index.html' || currentPath === '';

    drawer.innerHTML = `
      <div class="nav-drawer-top">
        <a href="/" style="display:flex; align-items:center; gap:8px;">
          <img src="/Images/Home/ktech-logo.webp" alt="KTECH Home Appliances" style="height:30px; width:auto; object-fit:contain;">
        </a>
        <button class="nav-drawer-close" aria-label="Close navigation" type="button">✕</button>
      </div>

      <div class="nav-drawer-contact-bar">
        <a href="tel:${SITE_CONFIG.phoneRaw}" class="drawer-call-btn">📞 Call Sales</a>
        <a href="${SITE_CONFIG.whatsappLink}" target="_blank" rel="noopener noreferrer" class="drawer-wa-btn">💬 WhatsApp</a>
      </div>

      <div class="nav-drawer-links-wrap">
        <a href="/" class="drawer-link ${isHome ? 'active' : ''}">Home</a>
        <div class="drawer-accordion">
          <a href="/categories" class="drawer-link ${currentPath.startsWith('/categories') ? 'active' : ''}" style="justify-content:space-between;">
            <span>Categories</span>
            <span class="drawer-acc-arrow" onclick="event.preventDefault(); event.stopPropagation(); this.closest('.drawer-accordion').classList.toggle('expanded');" style="padding:4px 8px; font-size:12px; color:var(--color-primary); cursor:pointer;">▼</span>
          </a>
          <div class="drawer-accordion-content">
            <a href="/categories/cookware"><img src="/Images/categories/Cookware.png" alt="Cookware"> Cookware</a>
            <a href="/categories/tri-ply-cookware"><img src="/Images/categories/Tri-Ply_Cookware.jpg" alt="Tri-Ply Cookware"> Tri-Ply Cookware</a>
            <a href="/categories/lpg-gas-stoves"><img src="/Images/categories/LPG_Gas_Stoves.jpg" alt="LPG Gas Stoves"> LPG Gas Stoves</a>
            <a href="/categories/electrical-appliances"><img src="/Images/categories/Electronic_Appliances.jpg" alt="Electrical Appliances"> Electrical Appliances</a>
            <a href="/categories/dinner-sets"><img src="/Images/categories/Dinner_Sets.png" alt="Dinner Sets"> Dinner Sets</a>
            <a href="/categories/drinkware"><img src="/Images/categories/Drinkware.jpg" alt="Drinkware"> Drinkware</a>
            <a href="/categories/insulated-hot-boxes"><img src="/Images/categories/Dining_Serving.jpg" alt="Insulated Hot Boxes"> Insulated Hot Boxes</a>
            <a href="/categories/insulated-lunch-boxes"><img src="/Images/categories/Insulated_Lunch_Boxes.jpg" alt="Insulated Lunch Boxes"> Insulated Lunch Boxes</a>
            <a href="/categories/storage-containers"><img src="/Images/categories/Storage_Containers.jpg" alt="Storage Containers"> Storage Containers</a>
            <a href="/categories/stainless-steel-combo-sets"><img src="/Images/categories/Combo_Gift_Sets.jpg" alt="Stainless Steel Combo Sets"> Stainless Steel Combo Sets</a>
          </div>
        </div>
        <a href="/products" class="drawer-link ${currentPath.startsWith('/products') ? 'active' : ''}">All Products</a>
        <a href="/bulk-solutions" class="drawer-link ${currentPath.includes('bulk') ? 'active' : ''}">Bulk Solutions</a>
        <a href="/our-stores" class="drawer-link ${currentPath.includes('stores') ? 'active' : ''}">Our Stores</a>
        <a href="/about-us" class="drawer-link ${currentPath.includes('about') ? 'active' : ''}">About Us</a>
        <a href="/blogs" class="drawer-link ${currentPath.includes('blog') ? 'active' : ''}">Blogs & Guides</a>
        <a href="/contact" class="drawer-link ${currentPath.includes('contact') ? 'active' : ''}">Contact Us</a>
      </div>

      <div class="nav-drawer-actions">
        <button type="button" class="btn btn-outline btn-small" onclick="closeDrawer(); openQuoteModal('Catalogue Request');">Request Catalogue ↗</button>
        <button type="button" class="btn btn-primary btn-small" onclick="closeDrawer(); openQuoteModal('Bulk Wholesale Enquiry');">Get Bulk Quote ↗</button>
        <div style="font-size:11.5px; color:var(--color-muted); text-align:center; margin-top:4px;">
          Coimbatore Factory & Pan-India Hub Dispatch
        </div>
      </div>
    `;
    document.body.appendChild(drawer);
  }

  window.openDrawer = function() {
    drawer.classList.add('open');
    backdrop.classList.add('active');
    document.body.classList.add('mobile-nav-locked');
    if (menuToggle) {
      menuToggle.setAttribute('aria-expanded', 'true');
      menuToggle.textContent = '✕';
    }
  };

  window.closeDrawer = function() {
    drawer.classList.remove('open');
    backdrop.classList.remove('active');
    document.body.classList.remove('mobile-nav-locked');
    if (menuToggle) {
      menuToggle.setAttribute('aria-expanded', 'false');
      menuToggle.textContent = '☰';
    }
  };

  if (menuToggle) {
    menuToggle.onclick = function(e) {
      e.stopPropagation();
      if (drawer.classList.contains('open')) {
        closeDrawer();
      } else {
        openDrawer();
      }
    };
  }

  const closeBtn = drawer.querySelector('.nav-drawer-close');
  if (closeBtn) closeBtn.onclick = closeDrawer;
  backdrop.onclick = closeDrawer;

  // Close when clicking normal links inside drawer
  drawer.querySelectorAll('a.drawer-link').forEach(a => {
    a.addEventListener('click', () => {
      closeDrawer();
    });
  });
}

// ==========================================================================
// MOBILE STICKY BOTTOM ACTION BAR
// ==========================================================================
function initMobileBottomBar() {
  if (document.getElementById('mobile-bottom-bar')) return;

  const path = window.location.pathname.toLowerCase();
  const isProductDetail = Boolean(document.getElementById('product-detail-content')) || (path.includes('/products/') && path !== '/products' && path !== '/products.html') || window.location.href.includes('product-detail.html');

  const bar = document.createElement('nav');
  bar.id = 'mobile-bottom-bar';
  bar.className = 'mobile-bottom-bar' + (isProductDetail ? ' product-action-bar' : '');
  bar.setAttribute('aria-label', 'Mobile Bottom Navigation');

  if (isProductDetail) {
    // Specialized Product Detail Sticky Action Bar
    const prodTitle = document.getElementById('prod-title')?.textContent?.trim() || 'KTECH Appliance';
    bar.innerHTML = `
      <a href="${SITE_CONFIG.whatsappLink}?text=${encodeURIComponent('Hi KTECH, I am interested in getting pricing and specs for: ' + prodTitle)}" target="_blank" rel="noopener noreferrer" class="btn-mobile-wa" id="m-bar-wa-prod">
        <svg viewBox="0 0 24 24" style="width:20px;height:20px;fill:currentColor;"><path d="M12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2zm.01 18.06c-1.49 0-2.94-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.03 8.03 0 0 1-1.24-4.29c0-4.47 3.64-8.11 8.12-8.11 2.17 0 4.21.85 5.74 2.38a8.08 8.08 0 0 1 2.38 5.73c-.01 4.47-3.65 8.05-8.21 8.05z"/></svg>
        <span>WhatsApp</span>
      </a>
      <button type="button" class="btn-mobile-quote" onclick="openQuoteModal(document.getElementById('prod-title')?.textContent?.trim() || '')">
        <svg viewBox="0 0 24 24" style="width:18px;height:18px;fill:currentColor;"><path d="M19 3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-2 10h-4v4h-2v-4H7v-2h4V7h2v4h4v2z"/></svg>
        <span>Request Quote ↗</span>
      </button>
    `;
  } else {
    // Standard Mobile Bottom Navigation Bar
    const isHome = path === '/' || path === '/index.html' || path === '';
    const isCategories = path.startsWith('/categories');
    const isProducts = path.startsWith('/products');

    bar.innerHTML = `
      <a href="/" class="m-bar-item ${isHome ? 'active' : ''}">
        <svg viewBox="0 0 24 24"><path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/></svg>
        <span>Home</span>
      </a>
      <a href="/categories" class="m-bar-item ${isCategories ? 'active' : ''}">
        <svg viewBox="0 0 24 24"><path d="M4 6h16v2H4zm0 5h16v2H4zm0 5h16v2H4z"/><circle cx="2" cy="7" r="1.5"/><circle cx="2" cy="12" r="1.5"/><circle cx="2" cy="17" r="1.5"/></svg>
        <span>Categories</span>
      </a>
      <a href="/products" class="m-bar-item ${isProducts ? 'active' : ''}">
        <svg viewBox="0 0 24 24"><path d="M19 6h-2c0-2.76-2.24-5-5-5S7 3.24 7 6H5c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm-7-3c1.66 0 3 1.34 3 3H9c0-1.66 1.34-3 3-3zm7 17H5V8h14v12z"/></svg>
        <span>Products</span>
      </a>
      <a href="${SITE_CONFIG.whatsappLink}?text=${encodeURIComponent('Hi KTECH, I am interested in your home and kitchen appliances.')}" target="_blank" rel="noopener noreferrer" class="m-bar-item m-bar-wa">
        <svg viewBox="0 0 24 24"><path d="M12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2zm.01 18.06c-1.49 0-2.94-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.03 8.03 0 0 1-1.24-4.29c0-4.47 3.64-8.11 8.12-8.11 2.17 0 4.21.85 5.74 2.38a8.08 8.08 0 0 1 2.38 5.73c-.01 4.47-3.65 8.05-8.21 8.05z"/></svg>
        <span>WhatsApp</span>
      </a>
      <button type="button" class="m-bar-item m-bar-quote" onclick="openQuoteSidebar('quote-list')" style="position:relative;">
        <svg viewBox="0 0 24 24"><path d="M19 6h-2c0-2.76-2.24-5-5-5S7 3.24 7 6H5c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm-7-3c1.66 0 3 1.34 3 3H9c0-1.66 1.34-3 3-3zm7 17H5V8h14v12z"/></svg>
        <span>Quote Cart</span>
        <span class="quote-count-badge m-bar-quote-badge" style="display:none;">0</span>
      </button>
    `;
  }

  document.body.appendChild(bar);
}

// Render Unified Footer
const footer = document.getElementById('site-footer');
if (footer) {
  footer.innerHTML = `
    <footer id="contact" class="footer ktech-footer">
      <!-- Top Gentle Aqua Wave Background Layer -->
      <div class="footer-top-wave" aria-hidden="true">
        <svg viewBox="0 0 1440 90" preserveAspectRatio="none">
          <path d="M0,48 C240,86 520,12 820,42 C1080,68 1280,18 1440,38 L1440,90 L0,90 Z" fill="rgba(214, 248, 250, 0.55)" />
        </svg>
      </div>

      <div class="footer-surface">
        <div class="container">
          <div class="footer-main-grid">
            <!-- Brand & Contact Column -->
            <div class="footer-brand-col">
              <a class="logo footer-logo-link" href="/" aria-label="KTECH Home Appliances">
                <img src="/Images/Home/ktech-logo-hires.png" alt="KTECH Home Appliances" class="logo-img footer-logo-img" height="44">
              </a>
              <p class="footer-brand-desc">Your trusted partner for quality kitchen appliances and home essentials. We bring comfort, convenience and value to every home and business.</p>
              <div class="footer-brand-divider" aria-hidden="true"></div>

              <div class="footer-contact-list">
                <a class="footer-contact-row" href="tel:${SITE_CONFIG.phoneRaw}">
                  <span class="footer-contact-icon" aria-hidden="true">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
                  </span>
                  <span>${SITE_CONFIG.phone}</span>
                </a>
                <a class="footer-contact-row" href="mailto:${SITE_CONFIG.email}">
                  <span class="footer-contact-icon" aria-hidden="true">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
                  </span>
                  <span>${SITE_CONFIG.email}</span>
                </a>
                <div class="footer-contact-row">
                  <span class="footer-contact-icon" aria-hidden="true">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                  </span>
                  <span>Coimbatore, Tamil Nadu – 641001</span>
                </div>
              </div>
            </div>

            <!-- Quick Links Column -->
            <div class="footer-link-col">
              <h3>Quick Links</h3>
              <nav class="footer-links-list" aria-label="Quick Links">
                <a href="/"><span class="footer-chevron">›</span> Home</a>
                <a href="/about-us"><span class="footer-chevron">›</span> About Us</a>
                <a href="/products"><span class="footer-chevron">›</span> Our Products</a>
                <a href="/categories"><span class="footer-chevron">›</span> Categories</a>
                <a href="/blogs"><span class="footer-chevron">›</span> Blogs</a>
                <a href="/contact"><span class="footer-chevron">›</span> Contact Us</a>
              </nav>
            </div>

            <!-- Our Products Column -->
            <div class="footer-link-col">
              <h3>Our Products</h3>
              <nav class="footer-links-list" aria-label="Our Products">
                <a href="/categories/cookware"><span class="footer-chevron">›</span> Cookware</a>
                <a href="/categories/tri-ply-cookware"><span class="footer-chevron">›</span> Tri-Ply Cookware</a>
                <a href="/categories/lpg-gas-stoves"><span class="footer-chevron">›</span> LPG Gas Stoves</a>
                <a href="/categories/electrical-appliances"><span class="footer-chevron">›</span> Electrical Appliances</a>
                <a href="/categories/dinner-sets"><span class="footer-chevron">›</span> Dinner Sets</a>
                <a href="/categories/drinkware"><span class="footer-chevron">›</span> Drinkware</a>
                <a href="/categories/insulated-hot-boxes"><span class="footer-chevron">›</span> Insulated Hot Boxes</a>
                <a href="/categories/insulated-lunch-boxes"><span class="footer-chevron">›</span> Insulated Lunch Boxes</a>
                <a href="/categories/storage-containers"><span class="footer-chevron">›</span> Storage Containers</a>
                <a href="/categories/stainless-steel-combo-sets"><span class="footer-chevron">›</span> Stainless Steel Combo Sets</a>
              </nav>
            </div>

            <!-- Customer Support Column -->
            <div class="footer-link-col">
              <h3>Customer Support</h3>
              <nav class="footer-links-list" aria-label="Customer Support">
                <a href="/request-quote" onclick="event.preventDefault(); openQuoteModal('Catalogue Request');"><span class="footer-chevron">›</span> Request Catalogue</a>
                <a href="/bulk-solutions"><span class="footer-chevron">›</span> Bulk Solutions</a>
                <a href="/request-quote"><span class="footer-chevron">›</span> Get Bulk Quote</a>
                <a href="/our-stores"><span class="footer-chevron">›</span> Our Retail Stores</a>
                <a href="/blogs"><span class="footer-chevron">›</span> Buying &amp; Care Guides</a>
                <a href="${SITE_CONFIG.whatsappLink}" target="_blank" rel="noopener noreferrer"><span class="footer-chevron">›</span> WhatsApp Support</a>
              </nav>
            </div>

            <!-- Newsletter & Social Column -->
            <div class="footer-newsletter-col">
              <h3>Subscribe to Our Newsletter</h3>
              <p class="footer-newsletter-copy">Get the latest product updates, offers and kitchen tips.</p>

              <form class="footer-newsletter-pill" id="footer-newsletter-form">
                <span class="footer-mail-prefix" aria-hidden="true">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
                </span>
                <input type="email" name="email" placeholder="Enter your email address" aria-label="Email address" required>
                <button type="submit">Subscribe</button>
              </form>
              <div style="font-size:11px; color:rgba(255,255,255,0.78); margin-top:6px;">By subscribing you agree to our <a href="/privacy-policy" style="color:#fff; text-decoration:underline;">Privacy Policy</a>.</div>
              <div class="footer-newsletter-status" id="footer-newsletter-status" role="status"></div>

              <div class="footer-follow-block">
                <h4>Follow Us</h4>
                <div class="footer-social-row">
                  <a href="${SITE_CONFIG.whatsappLink}" target="_blank" rel="noopener noreferrer" class="footer-social-btn" aria-label="Facebook">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/></svg>
                  </a>
                  <a href="${SITE_CONFIG.whatsappLink}" target="_blank" rel="noopener noreferrer" class="footer-social-btn" aria-label="Instagram">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>
                  </a>
                  <a href="${SITE_CONFIG.whatsappLink}" target="_blank" rel="noopener noreferrer" class="footer-social-btn" aria-label="YouTube">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.3 31.3 0 0 0 0 12a31.3 31.3 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.3 31.3 0 0 0 24 12a31.3 31.3 0 0 0-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z"/></svg>
                  </a>
                  <a href="${SITE_CONFIG.whatsappLink}" target="_blank" rel="noopener noreferrer" class="footer-social-btn" aria-label="LinkedIn">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"/><rect x="2" y="9" width="4" height="12"/><circle cx="4" cy="4" r="2"/></svg>
                  </a>
                  <a href="${SITE_CONFIG.whatsappLink}" target="_blank" rel="noopener noreferrer" class="footer-social-btn" aria-label="WhatsApp">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2zm.01 18.06c-1.49 0-2.94-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.03 8.03 0 0 1-1.24-4.29c0-4.47 3.64-8.11 8.12-8.11 2.17 0 4.21.85 5.74 2.38a8.08 8.08 0 0 1 2.38 5.73c-.01 4.47-3.65 8.05-8.21 8.05z"/></svg>
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Teal Wave Bottom Copyright Bar -->
      <div class="footer-bottom-wave-wrap">
        <svg class="footer-bottom-wave-svg" viewBox="0 0 1440 46" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0,26 C320,46 620,2 980,24 C1220,38 1360,18 1440,12 L1440,46 L0,46 Z" fill="#00a2a9" />
        </svg>
        <div class="footer-bottom-bar">
          <div class="container footer-bottom-inner">
            <span>© ${new Date().getFullYear()} KTECH Home Appliances. All rights reserved.</span>
            <div class="footer-legal-links">
              <a href="/privacy-policy">Privacy Policy</a>
              <span aria-hidden="true">|</span>
              <a href="/terms-of-use">Terms &amp; Conditions</a>
              <span aria-hidden="true">|</span>
              <a href="/categories">Sitemap</a>
            </div>
          </div>
        </div>
      </div>
    </footer>
  `;

  const nlForm = document.getElementById('footer-newsletter-form');
  const nlStatus = document.getElementById('footer-newsletter-status');
  if (nlForm) {
    nlForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      const input = nlForm.querySelector('input[type="email"]');
      const btn = nlForm.querySelector('button[type="submit"]');
      const email = input ? input.value.trim() : '';
      if (!email) return;

      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Saving...';
      }
      try {
        await fetch('/api/enquiries', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            name: 'Newsletter Subscriber',
            phone: 'Newsletter',
            email,
            subject: 'Newsletter Subscription',
            message: 'Subscribed via website footer newsletter bar.',
            enquiryType: 'Newsletter',
            consentAccepted: true,
            privacyVersion: '2026-12-v2',
            sourceUrl: window.location.pathname
          })
        });
      } catch (_) {
        // Ignore network errors cleanly and show confirmation feedback
      }
      if (nlStatus) {
        nlStatus.className = 'footer-newsletter-status show';
        nlStatus.textContent = '✓ Subscribed! Thank you for joining KTECH updates.';
      }
      nlForm.reset();
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Subscribe';
      }
    });
  }
}

// Add Floating WhatsApp Widget
if (!document.querySelector('.floating-whatsapp')) {
  const wa = document.createElement('a');
  wa.href = `${SITE_CONFIG.whatsappLink}?text=${encodeURIComponent('Hello KTECH team, I am interested in your products and would like more details.')}`;
  wa.target = '_blank';
  wa.rel = 'noopener noreferrer';
  wa.className = 'floating-whatsapp';
  wa.setAttribute('aria-label', 'Chat with KTECH on WhatsApp');
  wa.innerHTML = `
    <svg viewBox="0 0 24 24">
      <path d="M12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2zm.01 18.06c-1.49 0-2.94-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.03 8.03 0 0 1-1.24-4.29c0-4.47 3.64-8.11 8.12-8.11 2.17 0 4.21.85 5.74 2.38a8.08 8.08 0 0 1 2.38 5.73c-.01 4.47-3.65 8.05-8.21 8.05zm4.46-6.07c-.24-.12-1.44-.71-1.66-.79-.23-.08-.39-.12-.56.12-.17.24-.64.79-.79.95-.14.16-.29.18-.53.06-.25-.12-1.04-.38-1.98-1.22-.73-.65-1.23-1.46-1.37-1.7-.14-.24-.02-.38.11-.49.11-.11.25-.29.37-.43.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.56-1.35-.77-1.84-.2-.48-.41-.42-.56-.43h-.48c-.16 0-.42.06-.64.3-.23.24-.87.85-.87 2.07s.89 2.4 1.01 2.57c.13.16 1.76 2.68 4.26 3.76.6.26 1.06.41 1.42.53.6.19 1.15.16 1.58.1.48-.07 1.44-.59 1.64-1.16.2-.57.2-1.06.14-1.16-.06-.1-.23-.16-.48-.28z"/>
    </svg>
    <span>WhatsApp Us</span>
  `;
  document.body.appendChild(wa);
}

// In-Page Contact Form Submission Handler (Connects to /api/enquiries)
const contactForm = document.querySelector('#contact-form');
if (contactForm) {
  contactForm.addEventListener('submit', async function (e) {
    e.preventDefault();

    const form = e.currentTarget;
    const statusEl = document.querySelector('.form-status');
    const submitBtn = form.querySelector('#submit-btn');

    const formData = new FormData(form);
    const payload = {
      name: formData.get('name')?.toString().trim(),
      phone: formData.get('phone')?.toString().trim(),
      email: formData.get('email')?.toString().trim(),
      subject: formData.get('subject')?.toString().trim(),
      message: formData.get('message')?.toString().trim(),
      consentAccepted: form.querySelector('input[name="consentAccepted"]') ? Boolean(form.querySelector('input[name="consentAccepted"]').checked) : true,
      privacyVersion: '2026-12-v2'
    };

    if (statusEl) {
      statusEl.className = 'form-status show loading';
      statusEl.textContent = 'Submitting your enquiry...';
    }
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Submitting...';
    }

    try {
      const response = await fetch('/api/enquiries', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify(payload)
      });

      const result = await response.json();

      if (response.ok && result.success) {
        if (statusEl) {
          statusEl.className = 'form-status show success';
          const refBadge = result.referenceId ? `<span class="ref-badge">Ref: ${escHtml(result.referenceId)}</span>` : '';
          const waUrl = result.whatsappUrl || `${SITE_CONFIG.whatsappLink}?text=${encodeURIComponent(`Hi KTech, I submitted an enquiry regarding: ${payload.subject}`)}`;

          statusEl.innerHTML = `
            <div>✓ Thank you, <strong>${escHtml(payload.name)}</strong>! Your enquiry has been received successfully. ${refBadge}</div>
            <div style="margin-top:6px; font-size:12px; color:#007a80;">Our team will get back to you via phone or email shortly.</div>
            <div>
              <a href="${escHtml(waUrl)}" target="_blank" rel="noopener noreferrer" class="whatsapp-chat-link">
                💬 Continue enquiry on WhatsApp ↗
              </a>
            </div>
          `;
        }
        form.reset();
      } else {
        throw new Error(result.error || 'Unable to submit enquiry.');
      }
    } catch (err) {
      console.warn('Backend API submission fallback:', err);
      if (statusEl) {
        statusEl.className = 'form-status show error';
        const mailBody = `Name: ${payload.name}\nPhone: ${payload.phone}\nEmail: ${payload.email}\nSubject: ${payload.subject}\nMessage:\n${payload.message}`;
        const mailUrl = `mailto:${SITE_CONFIG.email}?subject=${encodeURIComponent('KTECH Enquiry: ' + payload.subject)}&body=${encodeURIComponent(mailBody)}`;
        const waUrl = `${SITE_CONFIG.whatsappLink}?text=${encodeURIComponent(`Hi KTech, my name is ${payload.name} (${payload.phone}). I would like to enquire about: ${payload.subject}. Message: ${payload.message}`)}`;

        statusEl.innerHTML = `
          <div>Enquiry prepared! Click below to send directly via Email or WhatsApp:</div>
          <div style="margin-top:8px; display:flex; gap:10px; flex-wrap:wrap;">
            <a href="${escHtml(mailUrl)}" class="btn btn-outline btn-small" style="background:#fff;">Send via Email App ↗</a>
            <a href="${escHtml(waUrl)}" target="_blank" rel="noopener noreferrer" class="whatsapp-chat-link" style="margin-top:0;">Send via WhatsApp ↗</a>
          </div>
        `;
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Send Enquiry ↗';
      }
    }
  });
}

// ==========================================================================
// DYNAMIC RUNNING NUMBERS ON SCROLL (IntersectionObserver Counter)
// ==========================================================================
function initScrollCounters() {
  const metricContainers = document.querySelectorAll('.metrics, .client-metrics');
  if (!metricContainers.length) return;

  function parseCounterMeta(el) {
    if (el._counterMeta) return el._counterMeta;

    const hasExplicit = el.hasAttribute('data-target');
    let target = 0;
    let suffix = '+';
    let hasComma = false;

    if (hasExplicit) {
      target = parseFloat(el.getAttribute('data-target')) || 0;
      suffix = el.getAttribute('data-suffix') !== null ? el.getAttribute('data-suffix') : '+';
      hasComma = el.getAttribute('data-format') === 'comma' || target >= 1000;
    } else {
      const raw = el.textContent.trim().replace(/\s+/g, '');
      hasComma = raw.includes(',');
      const match = raw.match(/^([\d,.]+)(.*)$/);
      if (match) {
        target = parseFloat(match[1].replace(/,/g, '')) || 0;
        suffix = match[2] || '';
      } else {
        target = parseFloat(raw) || 0;
      }
    }

    el._counterMeta = { target, suffix, hasComma };
    return el._counterMeta;
  }

  function animateCounter(el) {
    if (el._hasRun) return;
    el._hasRun = true;

    const meta = parseCounterMeta(el);
    const startVal = 0;
    const endVal = meta.target;
    const duration = 1600; // 1.6 seconds smooth deceleration
    let startTimestamp = null;

    el.textContent = '0' + meta.suffix;

    function update(timestamp) {
      if (!startTimestamp) startTimestamp = timestamp;
      const elapsed = timestamp - startTimestamp;
      const progress = Math.min(elapsed / duration, 1);

      // Ease Out Cubic: fast acceleration, graceful deceleration
      const ease = 1 - Math.pow(1 - progress, 3);
      const current = Math.floor(startVal + (endVal - startVal) * ease);

      el.textContent = (meta.hasComma ? current.toLocaleString('en-IN') : current) + meta.suffix;

      if (progress < 1) {
        el._animFrame = requestAnimationFrame(update);
      } else {
        el.textContent = (meta.hasComma ? endVal.toLocaleString('en-IN') : endVal) + meta.suffix;
        el._animFrame = null;
      }
    }

    if (el._animFrame) cancelAnimationFrame(el._animFrame);
    el._animFrame = requestAnimationFrame(update);
  }

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      const numbers = entry.target.querySelectorAll('strong');
      if (entry.isIntersecting) {
        numbers.forEach(el => animateCounter(el));
      } else {
        // Reset when scrolled out of view so it animates again when scrolling back
        numbers.forEach(el => {
          if (el._animFrame) {
            cancelAnimationFrame(el._animFrame);
            el._animFrame = null;
          }
          el._hasRun = false;
        });
      }
    });
  }, {
    threshold: 0.25,
    rootMargin: '0px 0px -40px 0px'
  });

  metricContainers.forEach(container => observer.observe(container));
}

// Check URL hash for Right Quote Sidebar trigger
if (window.location.hash === '#request-quote' || window.location.hash === '#quote') {
  setTimeout(() => openQuoteSidebar('bulk-quote', { name: 'Quick Quotation' }), 300);
}

// Initialize Mobile Experience & Header Enhancement
function initMobileExperience() {
  enhanceHeader();
  initMobileDrawer();
  initMobileBottomBar();
  initScrollCounters();
  updateAllQuoteUI();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initMobileExperience);
} else {
  initMobileExperience();
}

// ==========================================================================
// CUSTOM KTECH COLLECTION FILTER DRAWER, SORT POPOVER & DUAL PRICE SLIDER
// ==========================================================================
window.KtechCollectionUI = (function () {
  let ctx = null;

  function itemSearchBlob(item) {
    return [
      item.name,
      item.category_name,
      item.category_id,
      item.short_description,
      item.full_description,
      item.description,
      typeof item.specifications === 'string' ? item.specifications : JSON.stringify(item.specifications || {}),
      typeof item.features === 'string' ? item.features : JSON.stringify(item.features || []),
      typeof item.variants === 'string' ? item.variants : JSON.stringify(item.variants || [])
    ].filter(Boolean).join(' ');
  }

  const PRODUCT_FACETS = [
    { id: 'triply_ss', label: 'Stainless Steel / Tri-Ply', group: 'Material & Construction', test: p => /stainless steel|tri-ply|triply|ss 304|18\/8/i.test(itemSearchBlob(p)) },
    { id: 'thermal_insulated', label: 'Thermal & Airtight Seal', group: 'Material & Construction', test: p => /insulated|puf|vacuum|airtight|hot box|lunch box|casserole|tiffin|container/i.test(itemSearchBlob(p)) },
    { id: 'induction', label: 'Induction & Gas Ready', group: 'Cooktop & Care', test: p => /induction|lpg|brass burner/i.test(itemSearchBlob(p)) },
    { id: 'dishwasher', label: 'Dishwasher Safe', group: 'Cooktop & Care', test: p => /dishwasher safe/i.test(itemSearchBlob(p)) },
    { id: 'isi_safety', label: 'ISI Safety / Copper Motor', group: 'Features & Gifting', test: p => /isi certified|copper motor|overload|safety valve|thermal/i.test(itemSearchBlob(p)) },
    { id: 'multi_var', label: 'Multi-Size Variants', group: 'Features & Gifting', test: p => parseProdJsonList(p.variants).length >= 2 },
    { id: 'gifting', label: 'Combo Sets & Gift Ready', group: 'Features & Gifting', test: p => /combo|gift|hamper|corporate|presentation box|celebration/i.test(itemSearchBlob(p)) }
  ];

  const CATEGORY_FACETS = [
    { id: 'cat_cookware', label: 'Cookware, Tri-Ply & Gas Stoves', group: 'Range Type', test: c => /cookware|stove/i.test((c.name || '') + ' ' + (c.slug || '')) },
    { id: 'cat_appliances', label: 'Electrical Appliances', group: 'Range Type', test: c => /electrical|appliance/i.test((c.name || '') + ' ' + (c.slug || '')) },
    { id: 'cat_dining', label: 'Dinner Sets & Drinkware', group: 'Range Type', test: c => /dinner|drinkware/i.test((c.name || '') + ' ' + (c.slug || '')) },
    { id: 'cat_storage_insulated', label: 'Storage, Hot Boxes & Lunch Boxes', group: 'Range Type', test: c => /storage|container|hot-box|hot box|lunch-box|lunch box/i.test((c.name || '') + ' ' + (c.slug || '')) },
    { id: 'cat_combos', label: 'Stainless Steel Combo Sets', group: 'Range Type', test: c => /combo/i.test((c.name || '') + ' ' + (c.slug || '')) },
    { id: 'cat_multi', label: '2+ Product Models Available', group: 'Availability', test: c => Number(c.product_count) >= 2 }
  ];

  function ensureDrawerDom() {
    let backdrop = document.getElementById('ktech-filter-backdrop');
    if (backdrop) return backdrop;

    backdrop = document.createElement('div');
    backdrop.id = 'ktech-filter-backdrop';
    backdrop.className = 'ktech-filter-backdrop';
    backdrop.onclick = e => {
      if (e.target === backdrop) closeDrawer();
    };
    backdrop.innerHTML = `
      <aside id="ktech-filter-drawer" class="ktech-filter-drawer" role="dialog" aria-modal="true" aria-label="Filter Collection">
        <div class="kfd-header">
          <div>
            <span class="kfd-eyebrow">REFINE CATALOGUE</span>
            <h3 class="kfd-title">Custom Filters</h3>
          </div>
          <button type="button" class="kfd-close" aria-label="Close Filter Drawer" onclick="KtechCollectionUI.close()">✕</button>
        </div>
        <div class="kfd-body" id="kfd-body"></div>
        <div class="kfd-footer">
          <button type="button" class="kfd-reset-btn" id="kfd-reset-btn" onclick="KtechCollectionUI.reset()">Reset All</button>
          <button type="button" class="kfd-apply-btn" id="kfd-apply-btn" onclick="KtechCollectionUI.close()">Show Products</button>
        </div>
      </aside>
    `;
    document.body.appendChild(backdrop);
    return backdrop;
  }

  function openDrawer() {
    if (!ctx) return;
    ensureDrawerDom();
    renderDrawerBody();
    const bd = document.getElementById('ktech-filter-backdrop');
    if (bd) bd.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function closeDrawer() {
    const bd = document.getElementById('ktech-filter-backdrop');
    if (bd) bd.classList.remove('open');
    document.body.style.overflow = '';
  }

  function getSortOptions(mode) {
    if (mode === 'categories-list') {
      return [
        { val: 'featured', label: 'Best selling' },
        { val: 'name-asc', label: 'Name: A – Z' },
        { val: 'name-desc', label: 'Name: Z – A' },
        { val: 'count-desc', label: 'Most Products First' }
      ];
    }
    return [
      { val: 'featured', label: 'Best selling' },
      { val: 'price-asc', label: 'Price: Low to High' },
      { val: 'price-desc', label: 'Price: High to Low' },
      { val: 'name-asc', label: 'Name: A – Z' },
      { val: 'name-desc', label: 'Name: Z – A' }
    ];
  }

  function matchesFilters(item, state) {
    const q = state.search.trim().toLowerCase();
    if (q) {
      const hay = `${item.name || ''} ${item.brand || ''} ${item.category_name || ''} ${item.short_description || ''} ${item.description || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }

    if (ctx.mode !== 'categories-list') {
      if (state.categories.size > 0) {
        const matchCat = state.categories.has(item.category_id) || state.categories.has(item.category_slug);
        if (!matchCat) return false;
      }
      const price = Number(item.price) || 0;
      if (state.priceMin > 0 && price < state.priceMin) return false;
      if (state.priceMax < ctx.maxPrice && price > state.priceMax) return false;

      for (const fId of state.facets) {
        const facet = PRODUCT_FACETS.find(f => f.id === fId);
        if (facet && !facet.test(item)) return false;
      }
    } else {
      for (const fId of state.facets) {
        const facet = CATEGORY_FACETS.find(f => f.id === fId);
        if (facet && !facet.test(item)) return false;
      }
    }
    return true;
  }

  function getFilteredItems() {
    let list = ctx.items.filter(it => matchesFilters(it, ctx.state));
    const s = ctx.state.sort;
    if (s === 'price-asc') list.sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
    if (s === 'price-desc') list.sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
    if (s === 'name-asc') list.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
    if (s === 'name-desc') list.sort((a, b) => String(b.name || '').localeCompare(String(a.name || '')));
    if (s === 'count-desc') list.sort((a, b) => (Number(b.product_count) || 0) - (Number(a.product_count) || 0));
    return list;
  }

  function activeFilterCount() {
    if (!ctx) return 0;
    let c = 0;
    if (ctx.state.search.trim()) c++;
    c += ctx.state.categories.size;
    if (ctx.mode !== 'categories-list' && (ctx.state.priceMin > 0 || ctx.state.priceMax < ctx.maxPrice)) c++;
    c += ctx.state.facets.size;
    return c;
  }

  function renderControlsBar() {
    if (!ctx || !ctx.controlsBarEl) return;
    const filteredCount = getFilteredItems().length;
    const noun = ctx.mode === 'categories-list'
      ? (filteredCount === 1 ? 'category' : 'categories')
      : (filteredCount === 1 ? 'product' : 'products');
    const sortOpts = getSortOptions(ctx.mode);
    const activeSort = sortOpts.find(o => o.val === ctx.state.sort) || sortOpts[0];
    const filterCount = activeFilterCount();

    ctx.controlsBarEl.innerHTML = `
      <div class="ktech-collection-topbar">
        <div class="ktech-count-label" id="ktech-collection-count">${filteredCount} ${noun}</div>

        <div class="ktech-controls-group">
          <div class="ktech-custom-sort" id="ktech-custom-sort">
            <button type="button" class="ktech-pill-sort-btn" id="ktech-sort-trigger" aria-haspopup="listbox" aria-expanded="false">
              <span class="ktech-pill-sort-left">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <line x1="3" y1="6" x2="21" y2="6"/><line x1="6" y1="12" x2="18" y2="12"/><line x1="10" y1="18" x2="14" y2="18"/>
                </svg>
                <span>${escHtml(activeSort.label)}</span>
              </span>
              <svg class="ktech-sort-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polyline points="6 9 12 15 18 9"/>
              </svg>
            </button>
            <div class="ktech-custom-sort-menu" id="ktech-sort-menu" role="listbox">
              ${sortOpts.map(o => `
                <button type="button" class="ktech-sort-option ${o.val === ctx.state.sort ? 'selected' : ''}" data-sort="${o.val}" role="option" aria-selected="${o.val === ctx.state.sort}">
                  <span>${escHtml(o.label)}</span>
                  <span class="kso-check">✓</span>
                </button>
              `).join('')}
            </div>
          </div>

          <button type="button" class="ktech-pill-filter ${filterCount > 0 ? 'has-active' : ''}" id="ktech-filter-trigger" onclick="KtechCollectionUI.open()">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>
            </svg>
            <span>Filter</span>
            ${filterCount > 0 ? `<span class="ktech-filter-badge">${filterCount}</span>` : ''}
          </button>

          <div class="ktech-view-switch" role="group" aria-label="Toggle layout view">
            <button type="button" class="ktech-view-btn ${ctx.state.view === 'list' ? 'active' : ''}" id="ktech-view-list" aria-label="List view" onclick="KtechCollectionUI.setView('list')">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="4" y="4" width="16" height="6" rx="1.5"/><rect x="4" y="14" width="16" height="6" rx="1.5"/>
              </svg>
            </button>
            <button type="button" class="ktech-view-btn ${ctx.state.view === 'grid' ? 'active' : ''}" id="ktech-view-grid" aria-label="Grid view" onclick="KtechCollectionUI.setView('grid')">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="4" y="4" width="6.5" height="6.5" rx="1.2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.2"/>
                <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.2"/>
              </svg>
            </button>
          </div>
        </div>
      </div>
      ${renderActiveChipsMarkup()}
    `;

    const sortBox = document.getElementById('ktech-custom-sort');
    const sortBtn = document.getElementById('ktech-sort-trigger');
    sortBtn?.addEventListener('click', e => {
      e.stopPropagation();
      const open = sortBox.classList.toggle('open');
      sortBtn.setAttribute('aria-expanded', String(open));
    });
    sortBox?.querySelectorAll('.ktech-sort-option').forEach(opt => {
      opt.addEventListener('click', e => {
        e.stopPropagation();
        ctx.state.sort = opt.getAttribute('data-sort') || 'featured';
        sortBox.classList.remove('open');
        applyAll();
      });
    });

    if (!window._ktechSortDocBound) {
      window._ktechSortDocBound = true;
      document.addEventListener('click', () => {
        document.getElementById('ktech-custom-sort')?.classList.remove('open');
      });
    }
  }

  function renderActiveChipsMarkup() {
    const chips = [];
    if (ctx.state.search.trim()) {
      chips.push(`<button type="button" class="ktech-active-chip" onclick="KtechCollectionUI.clearChip('search')">Search: "${escHtml(ctx.state.search.trim())}" <span>✕</span></button>`);
    }
    if (ctx.mode !== 'categories-list' && (ctx.state.priceMin > 0 || ctx.state.priceMax < ctx.maxPrice)) {
      chips.push(`<button type="button" class="ktech-active-chip" onclick="KtechCollectionUI.clearChip('price')">₹${ctx.state.priceMin.toLocaleString('en-IN')} – ₹${ctx.state.priceMax.toLocaleString('en-IN')} <span>✕</span></button>`);
    }
    for (const cSlug of ctx.state.categories) {
      const cat = ctx.categories.find(c => c.slug === cSlug || c.id === cSlug);
      chips.push(`<button type="button" class="ktech-active-chip" onclick="KtechCollectionUI.clearChip('category', '${escHtml(cSlug)}')">${escHtml(cat ? cat.name : cSlug)} <span>✕</span></button>`);
    }
    const facetPool = ctx.mode === 'categories-list' ? CATEGORY_FACETS : PRODUCT_FACETS;
    for (const fId of ctx.state.facets) {
      const f = facetPool.find(x => x.id === fId);
      if (f) chips.push(`<button type="button" class="ktech-active-chip" onclick="KtechCollectionUI.clearChip('facet', '${escHtml(fId)}')">${escHtml(f.label)} <span>✕</span></button>`);
    }
    if (!chips.length) return '';
    return `
      <div class="ktech-active-chips-row">
        ${chips.join('')}
        <button type="button" class="ktech-clear-all-link" onclick="KtechCollectionUI.reset()">Clear all</button>
      </div>
    `;
  }

  function renderDrawerBody() {
    const body = document.getElementById('kfd-body');
    const applyBtn = document.getElementById('kfd-apply-btn');
    if (!body || !ctx) return;

    const filtered = getFilteredItems();
    const noun = ctx.mode === 'categories-list'
      ? (filtered.length === 1 ? 'Category' : 'Categories')
      : (filtered.length === 1 ? 'Product' : 'Products');
    if (applyBtn) applyBtn.textContent = `Show ${filtered.length} ${noun}`;

    let html = `
      <div class="kfd-section">
        <div class="kfd-sec-title">Search Keyword</div>
        <div class="kfd-search-wrap">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
          </svg>
          <input type="text" id="kfd-search-input" value="${escHtml(ctx.state.search)}" placeholder="${ctx.mode === 'categories-list' ? 'Search categories...' : 'Search products, watts, litre...'}" oninput="KtechCollectionUI.setSearch(this.value)">
          ${ctx.state.search ? `<button type="button" class="kfd-clear-x" onclick="KtechCollectionUI.setSearch('')">✕</button>` : ''}
        </div>
      </div>
    `;

    if (ctx.mode !== 'categories-list') {
      const leftPct = Math.round((ctx.state.priceMin / ctx.maxPrice) * 100);
      const rightPct = Math.round((ctx.state.priceMax / ctx.maxPrice) * 100);
      const isAll = ctx.state.priceMin === 0 && ctx.state.priceMax >= ctx.maxPrice;
      const isUnder1500 = ctx.state.priceMin === 0 && ctx.state.priceMax === 1500;
      const isMid = ctx.state.priceMin === 1500 && ctx.state.priceMax === 3000;
      const isAbove3000 = ctx.state.priceMin === 3000 && ctx.state.priceMax >= ctx.maxPrice;

      html += `
        <div class="kfd-section">
          <div class="kfd-sec-title">
            <span>Price Range</span>
            <span class="kfd-sec-val" id="kfd-price-readout">₹${ctx.state.priceMin.toLocaleString('en-IN')} – ₹${ctx.state.priceMax.toLocaleString('en-IN')}</span>
          </div>

          <div class="kfd-range-wrap">
            <div class="kfd-range-track">
              <div class="kfd-range-fill" id="kfd-range-fill" style="left:${leftPct}%; width:${Math.max(0, rightPct - leftPct)}%;"></div>
            </div>
            <input type="range" id="kfd-slider-min" min="0" max="${ctx.maxPrice}" step="50" value="${ctx.state.priceMin}" aria-label="Minimum Price Slider" oninput="KtechCollectionUI.onSliderInput('min', this.value)">
            <input type="range" id="kfd-slider-max" min="0" max="${ctx.maxPrice}" step="50" value="${ctx.state.priceMax}" aria-label="Maximum Price Slider" oninput="KtechCollectionUI.onSliderInput('max', this.value)">
          </div>

          <div class="kfd-price-inputs">
            <div class="kfd-price-box">
              <span>Min ₹</span>
              <input type="number" id="kfd-input-min" min="0" max="${ctx.maxPrice}" step="50" value="${ctx.state.priceMin}" onchange="KtechCollectionUI.setPriceInputs(this.value, null)">
            </div>
            <span class="kfd-price-sep">–</span>
            <div class="kfd-price-box">
              <span>Max ₹</span>
              <input type="number" id="kfd-input-max" min="0" max="${ctx.maxPrice}" step="50" value="${ctx.state.priceMax}" onchange="KtechCollectionUI.setPriceInputs(null, this.value)">
            </div>
          </div>

          <div class="kfd-chip-grid" style="margin-top:10px;">
            <button type="button" class="kfd-preset-chip ${isAll ? 'active' : ''}" onclick="KtechCollectionUI.setPricePreset(0, ${ctx.maxPrice})">All Prices</button>
            <button type="button" class="kfd-preset-chip ${isUnder1500 ? 'active' : ''}" onclick="KtechCollectionUI.setPricePreset(0, 1500)">Under ₹1,500</button>
            <button type="button" class="kfd-preset-chip ${isMid ? 'active' : ''}" onclick="KtechCollectionUI.setPricePreset(1500, 3000)">₹1,500 – ₹3,000</button>
            <button type="button" class="kfd-preset-chip ${isAbove3000 ? 'active' : ''}" onclick="KtechCollectionUI.setPricePreset(3000, ${ctx.maxPrice})">₹3,000+</button>
          </div>
        </div>
      `;

      // Category section: Multi-checkbox filter on /products OR quick category switcher on /categories/:slug
      if (ctx.mode === 'products' && ctx.categories.length > 0) {
        html += `
          <div class="kfd-section">
            <div class="kfd-sec-title">Category</div>
            <div class="kfd-check-list">
              ${ctx.categories.map(c => {
                const count = ctx.items.filter(it => it.category_id === c.id || it.category_slug === c.slug).length;
                if (count === 0) return '';
                const checked = ctx.state.categories.has(c.slug) || ctx.state.categories.has(c.id);
                return `
                  <label class="kfd-check-item ${checked ? 'is-checked' : ''}">
                    <input type="checkbox" ${checked ? 'checked' : ''} onchange="KtechCollectionUI.toggleCategory('${escHtml(c.slug)}')">
                    <span class="kfd-check-box">✓</span>
                    <span class="kfd-check-label">${escHtml(c.name)}</span>
                    <span class="kfd-check-cnt">(${count})</span>
                  </label>
                `;
              }).join('')}
            </div>
          </div>
        `;
      } else if (ctx.mode === 'category-detail' && ctx.categories.length > 0) {
        html += `
          <div class="kfd-section">
            <div class="kfd-sec-title">Browse Other Categories</div>
            <div class="kfd-chip-grid">
              ${ctx.categories.map(c => `
                <a href="/categories/${encodeURIComponent(c.slug)}" class="kfd-cat-jump ${c.slug === ctx.activeCategorySlug ? 'active' : ''}">${escHtml(c.name)}</a>
              `).join('')}
            </div>
          </div>
        `;
      }
    }

    // Other Options (Real Facets grouped cleanly)
    const facets = ctx.mode === 'categories-list' ? CATEGORY_FACETS : PRODUCT_FACETS;
    const groups = [...new Set(facets.map(f => f.group))];
    groups.forEach(groupName => {
      const grpFacets = facets.filter(f => f.group === groupName);
      html += `
        <div class="kfd-section">
          <div class="kfd-sec-title">${escHtml(groupName)}</div>
          <div class="kfd-check-list">
            ${grpFacets.map(f => {
              const cnt = ctx.items.filter(it => f.test(it)).length;
              if (cnt === 0) return '';
              const checked = ctx.state.facets.has(f.id);
              return `
                <label class="kfd-check-item ${checked ? 'is-checked' : ''}">
                  <input type="checkbox" ${checked ? 'checked' : ''} onchange="KtechCollectionUI.toggleFacet('${escHtml(f.id)}')">
                  <span class="kfd-check-box">✓</span>
                  <span class="kfd-check-label">${escHtml(f.label)}</span>
                  <span class="kfd-check-cnt">(${cnt})</span>
                </label>
              `;
            }).join('')}
          </div>
        </div>
      `;
    });

    body.innerHTML = html;
  }

  function applyAll(skipDrawerRender = false) {
    if (!ctx) return;
    const filtered = getFilteredItems();

    renderControlsBar();

    if (ctx.gridEl) {
      ctx.gridEl.classList.toggle('is-list-view', ctx.state.view === 'list');
      if (filtered.length === 0) {
        ctx.gridEl.innerHTML = `
          <div style="grid-column:1/-1; text-align:center; padding:56px 20px; background:#fff; border-radius:16px; border:1px solid var(--color-border);">
            <h3 style="color:var(--color-heading); margin-bottom:8px;">No Matching Items Found</h3>
            <p style="color:var(--color-muted); font-size:14px; margin-bottom:18px;">Try widening your price range, clearing categories, or adjusting other filter options.</p>
            <button type="button" class="btn btn-primary btn-small" onclick="KtechCollectionUI.reset()">Reset All Filters ↗</button>
          </div>
        `;
      } else {
        ctx.gridEl.innerHTML = filtered.map(it =>
          ctx.mode === 'categories-list' ? window.renderCategoryCardHtml(it) : window.renderProductCardHtml(it)
        ).join('');
      }
    }

    const applyBtn = document.getElementById('kfd-apply-btn');
    if (applyBtn) {
      const noun = ctx.mode === 'categories-list'
        ? (filtered.length === 1 ? 'Category' : 'Categories')
        : (filtered.length === 1 ? 'Product' : 'Products');
      applyBtn.textContent = `Show ${filtered.length} ${noun}`;
    }
    if (!skipDrawerRender && document.getElementById('ktech-filter-backdrop')?.classList.contains('open')) {
      renderDrawerBody();
    }
  }

  return {
    mount(options) {
      const items = Array.isArray(options.items) ? options.items : [];
      const highestPrice = items.reduce((mx, p) => Math.max(mx, Number(p.price) || 0), 0);
      const maxPrice = Math.max(5000, Math.ceil(highestPrice / 500) * 500);
      const initCat = options.initialCategory ? new Set([options.initialCategory]) : new Set();

      ctx = {
        mode: options.mode || 'products',
        items,
        categories: Array.isArray(options.categories) ? options.categories : [],
        gridEl: options.gridEl,
        controlsBarEl: options.controlsBarEl,
        activeCategorySlug: options.activeCategorySlug || '',
        maxPrice,
        state: {
          search: options.initialSearch || '',
          categories: initCat,
          priceMin: 0,
          priceMax: maxPrice,
          facets: new Set(),
          sort: 'featured',
          view: 'grid'
        }
      };

      ensureDrawerDom();
      applyAll(true);
    },
    open: openDrawer,
    close: closeDrawer,
    setView(mode) {
      if (!ctx) return;
      ctx.state.view = mode === 'list' ? 'list' : 'grid';
      applyAll(true);
    },
    setSearch(val) {
      if (!ctx) return;
      ctx.state.search = String(val || '');
      applyAll(true);
    },
    onSliderInput(which, rawVal) {
      if (!ctx) return;
      let val = Math.max(0, Math.min(ctx.maxPrice, Number(rawVal) || 0));
      if (which === 'min') {
        val = Math.min(val, ctx.state.priceMax - 100);
        ctx.state.priceMin = Math.max(0, val);
      } else {
        val = Math.max(val, ctx.state.priceMin + 100);
        ctx.state.priceMax = Math.min(ctx.maxPrice, val);
      }
      const sMin = document.getElementById('kfd-slider-min');
      const sMax = document.getElementById('kfd-slider-max');
      const iMin = document.getElementById('kfd-input-min');
      const iMax = document.getElementById('kfd-input-max');
      const fill = document.getElementById('kfd-range-fill');
      const read = document.getElementById('kfd-price-readout');
      if (sMin) sMin.value = ctx.state.priceMin;
      if (sMax) sMax.value = ctx.state.priceMax;
      if (iMin) iMin.value = ctx.state.priceMin;
      if (iMax) iMax.value = ctx.state.priceMax;
      if (fill) {
        const l = (ctx.state.priceMin / ctx.maxPrice) * 100;
        const r = (ctx.state.priceMax / ctx.maxPrice) * 100;
        fill.style.left = l + '%';
        fill.style.width = Math.max(0, r - l) + '%';
      }
      if (read) read.textContent = `₹${ctx.state.priceMin.toLocaleString('en-IN')} – ₹${ctx.state.priceMax.toLocaleString('en-IN')}`;
      applyAll(true);
    },
    setPriceInputs(minRaw, maxRaw) {
      if (!ctx) return;
      let pMin = minRaw !== null && minRaw !== '' ? Math.max(0, Number(minRaw)) : ctx.state.priceMin;
      let pMax = maxRaw !== null && maxRaw !== '' ? Math.min(ctx.maxPrice, Number(maxRaw)) : ctx.state.priceMax;
      if (pMin > pMax) [pMin, pMax] = [pMax, pMin];
      ctx.state.priceMin = pMin;
      ctx.state.priceMax = pMax;
      applyAll();
    },
    setPricePreset(minV, maxV) {
      if (!ctx) return;
      ctx.state.priceMin = Number(minV) || 0;
      ctx.state.priceMax = Number(maxV) || ctx.maxPrice;
      applyAll();
    },
    toggleCategory(slug) {
      if (!ctx) return;
      if (ctx.state.categories.has(slug)) ctx.state.categories.delete(slug);
      else ctx.state.categories.add(slug);
      applyAll();
    },
    toggleFacet(id) {
      if (!ctx) return;
      if (ctx.state.facets.has(id)) ctx.state.facets.delete(id);
      else ctx.state.facets.add(id);
      applyAll();
    },
    clearChip(type, key) {
      if (!ctx) return;
      if (type === 'search') ctx.state.search = '';
      if (type === 'price') { ctx.state.priceMin = 0; ctx.state.priceMax = ctx.maxPrice; }
      if (type === 'category' && key) ctx.state.categories.delete(key);
      if (type === 'facet' && key) ctx.state.facets.delete(key);
      applyAll();
    },
    reset() {
      if (!ctx) return;
      ctx.state.search = '';
      ctx.state.categories.clear();
      ctx.state.priceMin = 0;
      ctx.state.priceMax = ctx.maxPrice;
      ctx.state.facets.clear();
      ctx.state.sort = 'featured';
      applyAll();
    }
  };
})();
