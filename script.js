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
  ['Non-Stick Cookware', '/Images/categories/Non-Stick_Cookware.jpg', 'non-stick-cookware'],
  ['Tri-Ply Cookware', '/Images/categories/Tri-Ply_Cookware.jpg', 'tri-ply-cookware'],
  ['LPG Gas Stoves', '/Images/categories/LPG_Gas_Stoves.jpg', 'lpg-gas-stoves'],
  ['Mixer & Grinders', '/Images/categories/Mixer_Grinders.jpg', 'mixer-grinders'],
  ['Electronic Appliances', '/Images/categories/Electronic_Appliances.jpg', 'electronic-appliances'],
  ['Dining & Serving', '/Images/categories/Dining_Serving.jpg', 'dining-serving'],
  ['Dinner Sets', '/Images/categories/Dinner_Sets.png', 'dinner-sets'],
  ['Drinkware', '/Images/categories/Drinkware.jpg', 'drinkware'],
  ['Combo Gift Sets', '/Images/categories/Combo_Gift_Sets.jpg', 'combo-gift-sets'],
  ['Festival Gift Packs', '/Images/categories/Festival_Gift_Packs.jpg', 'festival-gift-packs'],
  ['Value Series', '/Images/categories/Value_Series.jpg', 'value-series']
];

// Helper: Open Modal Dialog for Request Quote
function openQuoteModal(productName = '') {
  let modal = document.getElementById('ktech-quote-modal');
  if (!modal) {
    createQuoteModalElement();
    modal = document.getElementById('ktech-quote-modal');
  }
  const prodInput = modal.querySelector('input[name="product"]');
  if (prodInput && productName) {
    prodInput.value = productName;
  }
  modal.classList.add('open');
  document.body.style.overflow = 'hidden';
}

// Helper: Close all modals
function closeModals() {
  document.querySelectorAll('.ktech-modal-backdrop').forEach(m => m.classList.remove('open'));
  document.body.classList.remove('mobile-nav-locked');
  document.body.style.overflow = '';
}

// Helper: Create Quote Modal DOM
function createQuoteModalElement() {
  const div = document.createElement('div');
  div.id = 'ktech-quote-modal';
  div.className = 'ktech-modal-backdrop';
  div.innerHTML = `
    <div class="ktech-modal-box">
      <button class="modal-close-btn" aria-label="Close dialog" onclick="closeModals()">✕</button>
      <span class="eyebrow">✦ COMMERCIAL & BULK PRICING</span>
      <h2 style="font-family:'Playfair Display',Georgia,serif; margin:10px 0 6px; color:var(--color-heading); font-size:clamp(22px, 5.5vw, 28px);">Request Quotation</h2>
      <p style="color:var(--color-muted); font-size:13px; margin-bottom:16px; line-height:1.5;">
        Share your product requirements and delivery destination. Our wholesale commercial desk responds within 24 hours with official B2B pricing.
      </p>
      <form id="modal-quote-form" class="contact-form">
        <input name="customerName" placeholder="Your Name / Contact Person *" required autocomplete="name">
        <input name="phone" type="tel" inputmode="tel" placeholder="Mobile / WhatsApp Number *" required autocomplete="tel">
        <input name="companyName" placeholder="Company / Business Name (Optional)" autocomplete="organization">
        <input name="email" type="email" inputmode="email" placeholder="Official Email Address" autocomplete="email">
        <input name="product" placeholder="Product Required (e.g. 5L Pressure Cooker)">
        <input name="quantity" inputmode="numeric" placeholder="Estimated Quantity (e.g. 50 pcs / 100 sets)">
        <textarea name="customizationNotes" placeholder="Delivery destination, customization needs (e.g. logo engraving, special gift packaging) *" required style="grid-column:1/-1;"></textarea>
        <div style="grid-column:1/-1; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <button type="submit" class="btn btn-primary" id="modal-quote-submit" style="flex:1; min-height:46px; justify-content:center;">Submit Quote Request ↗</button>
          <a href="${SITE_CONFIG.whatsappLink}" target="_blank" class="whatsapp-chat-link" style="margin-top:0; flex:1; justify-content:center; min-height:46px;">💬 Quote via WhatsApp</a>
        </div>
      </form>
      <div class="form-status" id="modal-quote-status"></div>
    </div>
  `;
  document.body.appendChild(div);

  // Close when clicking outside modal box
  div.addEventListener('click', e => {
    if (e.target === div) closeModals();
  });

  // Modal Form Submission
  const form = div.querySelector('#modal-quote-form');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const statusEl = div.querySelector('#modal-quote-status');
    const submitBtn = div.querySelector('#modal-quote-submit');
    const formData = new FormData(form);

    statusEl.className = 'form-status show loading';
    statusEl.textContent = 'Submitting quotation request to KTECH sales desk...';
    submitBtn.disabled = true;

    try {
      const payload = {
        customerName: formData.get('customerName')?.toString().trim(),
        phone: formData.get('phone')?.toString().trim(),
        companyName: formData.get('companyName')?.toString().trim(),
        email: formData.get('email')?.toString().trim(),
        product: formData.get('product')?.toString().trim(),
        quantity: formData.get('quantity')?.toString().trim(),
        customizationNotes: formData.get('customizationNotes')?.toString().trim()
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
          <div>✓ Thank you, <strong>${payload.customerName}</strong>! Your quote request has been recorded. <span class="ref-badge">Ref: ${data.referenceId}</span></div>
          <div style="margin-top:6px; font-size:12px;">Our team will email or call you with pricing. You can also chat directly:</div>
          <a href="${data.whatsappUrl}" target="_blank" class="whatsapp-chat-link">💬 Open WhatsApp with Reference ↗</a>
        `;
        form.reset();
      } else {
        throw new Error(data.error || 'Failed to submit quote request.');
      }
    } catch (err) {
      statusEl.className = 'form-status show error';
      statusEl.textContent = 'Unable to connect to server. Please call +91 77088 78603 or use WhatsApp.';
    } finally {
      submitBtn.disabled = false;
    }
  });
}

// Pre-fill contact form with specific enquiry
function selectProductForEnquiry(productName) {
  const form = document.querySelector('#contact-form');
  const subjectInput = form?.querySelector('input[name="subject"]');
  const messageInput = form?.querySelector('textarea[name="message"]');
  const nameInput = form?.querySelector('input[name="name"]');

  if (subjectInput) {
    subjectInput.value = `Enquiry: ${productName}`;
    subjectInput.classList.add('highlight-field');
    setTimeout(() => subjectInput.classList.remove('highlight-field'), 1800);
  }

  const contactSection = document.getElementById('contact');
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
    // If on a page without in-page contact section, open Quote Modal
    openQuoteModal(productName);
  }
}

// Render Category / Product Cards
function renderCards(target, items) {
  const el = document.getElementById(target);
  if (!el) return;
  el.innerHTML = items
    .map(
      ([name, img, slug]) => {
        const imgSrc = window.normalizeImg(img, '/Images/categories/Cookware.png');
        return `
      <article class="category-card" data-category="${name}" style="overflow:hidden; min-width:0; display:flex; flex-direction:column;">
        <a href="${slug ? '/categories/' + slug : '/products'}" style="display:block;">
          <img loading="lazy" src="${imgSrc}" alt="${name}">
        </a>
        <div class="card-bottom" style="display:flex; justify-content:space-between; align-items:center; gap:8px; width:100%; box-sizing:border-box; min-width:0; padding:12px 6px 4px;">
          <h3 style="margin:0; font-size:14px; line-height:1.35; white-space:normal; overflow-wrap:break-word; word-wrap:break-word; flex:1; min-width:0;">
            <a href="${slug ? '/categories/' + slug : '/products'}" style="white-space:normal!important; overflow-wrap:break-word; word-wrap:break-word; word-break:normal; line-height:1.35; display:block; color:var(--color-heading); font-size:14px;">${name}</a>
          </h3>
          <a href="#contact" class="enquire-card-link" data-item="${name}" style="white-space:nowrap!important; flex-shrink:0;" aria-label="Enquire about ${name}">Enquire ↗</a>
        </div>
      </article>`;
      }
    )
    .join('');
}

// Enhance Header with Categories Dropdown and Active Links
function enhanceHeader() {
  const currentPath = window.location.pathname.toLowerCase();
  document.querySelectorAll('.nav-links a').forEach(a => {
    const href = a.getAttribute('href')?.toLowerCase();
    if (href === currentPath || (currentPath === '/' && (href === 'index.html' || href === '/'))) {
      a.classList.add('active');
    }
  });

  // Add Categories Dropdown Menu if not present
  const catLink = document.querySelector('.nav-links a[href="products.html"], .nav-links a[href="/products"], .nav-links a[href="/categories"]');
  if (catLink && !catLink.parentElement.classList.contains('nav-dropdown')) {
    const wrapper = document.createElement('div');
    wrapper.className = 'nav-dropdown';
    catLink.parentNode.insertBefore(wrapper, catLink);
    wrapper.appendChild(catLink);

    catLink.className = 'nav-dropdown-toggle' + (catLink.classList.contains('active') ? ' active' : '');
    catLink.innerHTML = `${catLink.textContent}`;

    const dropdown = document.createElement('div');
    dropdown.className = 'nav-dropdown-menu';
    dropdown.innerHTML = `
      <div style="font-size:11px; font-weight:800; color:var(--color-primary); padding:6px 14px 4px; text-transform:uppercase; letter-spacing:0.08em;">Browse Categories (12)</div>
      <a href="/categories"><img src="/Images/categories/Cookware.png" alt="All"> All Categories ↗</a>
      <a href="/categories/cookware"><img src="/Images/categories/Cookware.png" alt="Cookware"> Cookware</a>
      <a href="/categories/non-stick-cookware"><img src="/Images/categories/Non-Stick_Cookware.jpg" alt="Non-Stick"> Non-Stick Cookware</a>
      <a href="/categories/tri-ply-cookware"><img src="/Images/categories/Tri-Ply_Cookware.jpg" alt="Tri-Ply"> Tri-Ply Cookware</a>
      <a href="/categories/lpg-gas-stoves"><img src="/Images/categories/LPG_Gas_Stoves.jpg" alt="Gas Stoves"> LPG Gas Stoves</a>
      <a href="/categories/mixer-grinders"><img src="/Images/categories/Mixer_Grinders.jpg" alt="Mixers"> Mixer & Grinders</a>
      <a href="/categories/electronic-appliances"><img src="/Images/categories/Electronic_Appliances.jpg" alt="Appliances"> Electronic Appliances</a>
      <a href="/categories/dining-serving"><img src="/Images/categories/Dining_Serving.jpg" alt="Dining"> Dining & Serving</a>
      <a href="/categories/dinner-sets"><img src="/Images/categories/Dinner_Sets.png" alt="Dinner Sets"> Dinner Sets</a>
      <a href="/categories/drinkware"><img src="/Images/categories/Drinkware.jpg" alt="Drinkware"> Drinkware</a>
      <a href="/categories/combo-gift-sets"><img src="/Images/categories/Combo_Gift_Sets.jpg" alt="Combos"> Combo Gift Sets</a>
      <a href="/categories/festival-gift-packs"><img src="/Images/categories/Festival_Gift_Packs.jpg" alt="Festivals"> Festival Gift Packs</a>
      <a href="/categories/value-series"><img src="/Images/categories/Value_Series.jpg" alt="Value"> Value Series</a>
    `;
    wrapper.appendChild(dropdown);
  }
}

// Initialise Card Grids
renderCards('home-categories', defaultCategories);
renderCards('product-category-grid', defaultCategories);

// Try loading live categories from SQLite /api/categories
fetch('/api/categories')
  .then(res => res.json())
  .then(data => {
    if (data.success && data.categories?.length > 0) {
      const liveItems = data.categories.map(c => [c.name, c.image, c.slug]);
      renderCards('home-categories', liveItems);
      renderCards('product-category-grid', liveItems);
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

  // Handle CTA buttons
  const btn = e.target.closest('a');
  if (btn) {
    const text = btn.textContent.trim().toLowerCase();
    if (text.includes('request quote') || text.includes('get bulk quote')) {
      if (btn.getAttribute('href') === '#contact' || btn.getAttribute('href') === '/request-quote') {
        e.preventDefault();
        openQuoteModal('Bulk & Corporate Quotation');
      }
    } else if (text.includes('request catalogue') && btn.getAttribute('href') === '#contact') {
      e.preventDefault();
      selectProductForEnquiry('Product Catalogue & Price List');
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

  // 1. Group mobile header actions (WhatsApp + Hamburger Menu)
  let mobileActions = siteHeader ? siteHeader.querySelector('.mobile-header-actions') : null;
  if (siteHeader && menuToggle && !mobileActions) {
    mobileActions = document.createElement('div');
    mobileActions.className = 'mobile-header-actions';
    menuToggle.parentNode.insertBefore(mobileActions, menuToggle);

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
    mobileActions.appendChild(menuToggle);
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
            <a href="/categories/non-stick-cookware"><img src="/Images/categories/Non-Stick_Cookware.jpg" alt="Non-Stick"> Non-Stick Cookware</a>
            <a href="/categories/tri-ply-cookware"><img src="/Images/categories/Tri-Ply_Cookware.jpg" alt="Tri-Ply"> Tri-Ply Cookware</a>
            <a href="/categories/lpg-gas-stoves"><img src="/Images/categories/LPG_Gas_Stoves.jpg" alt="Stoves"> LPG Gas Stoves</a>
            <a href="/categories/mixer-grinders"><img src="/Images/categories/Mixer_Grinders.jpg" alt="Mixers"> Mixer & Grinders</a>
            <a href="/categories/electronic-appliances"><img src="/Images/categories/Electronic_Appliances.jpg" alt="Appliances"> Electronic Appliances</a>
            <a href="/categories/dining-serving"><img src="/Images/categories/Dining_Serving.jpg" alt="Dining"> Dining & Serving</a>
            <a href="/categories/dinner-sets"><img src="/Images/categories/Dinner_Sets.png" alt="Dinner Sets"> Dinner Sets</a>
            <a href="/categories/drinkware"><img src="/Images/categories/Drinkware.jpg" alt="Drinkware"> Drinkware</a>
            <a href="/categories/combo-gift-sets"><img src="/Images/categories/Combo_Gift_Sets.jpg" alt="Combos"> Combo Gift Sets</a>
            <a href="/categories/festival-gift-packs"><img src="/Images/categories/Festival_Gift_Packs.jpg" alt="Festivals"> Festival Gift Packs</a>
            <a href="/categories/value-series"><img src="/Images/categories/Value_Series.jpg" alt="Value"> Value Series</a>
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
  const isProductDetail = (path.includes('/products/') && path !== '/products' && path !== '/products.html') || window.location.href.includes('product-detail.html');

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
      <button type="button" class="m-bar-item m-bar-quote" onclick="openQuoteModal('Mobile Quick Action')">
        <svg viewBox="0 0 24 24"><path d="M19 3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-2 10h-4v4h-2v-4H7v-2h4V7h2v4h4v2z"/></svg>
        <span>Quote</span>
      </button>
    `;
  }

  document.body.appendChild(bar);
}

// Render Unified Footer
const footer = document.getElementById('site-footer');
if (footer) {
  footer.innerHTML = `
    <footer id="contact" class="footer">
      <div class="container">
        <div class="footer-grid">
          <div>
            <a class="logo" href="/" aria-label="KTECH Home Appliances">
              <img src="/Images/Home/ktech-logo.webp" alt="KTECH Home Appliances" class="logo-img footer-logo-img" style="height:36px!important;max-height:38px!important;width:auto!important;object-fit:contain!important;" height="36">
            </a>
            <p>Quality kitchenware, home appliances and corporate gifting solutions for modern homes, retailers and businesses.</p>
            <div class="contact-details" style="margin-top:15px; font-size:13px; line-height:1.7;">
              <div class="contact-item"><strong>📞 Phone:</strong> <a href="tel:${SITE_CONFIG.phoneRaw}" style="color:var(--color-primary-dark);">${SITE_CONFIG.phone}</a></div>
              <div class="contact-item"><strong>💬 WhatsApp:</strong> <a href="${SITE_CONFIG.whatsappLink}" target="_blank" style="color:var(--color-primary); font-weight:700;">+91 77088 78603</a></div>
              <div class="contact-item"><strong>✉ Email:</strong> <a href="mailto:${SITE_CONFIG.email}" style="color:var(--color-primary-dark);">${SITE_CONFIG.email}</a></div>
              <div class="contact-item"><strong>📍 Hub:</strong> <span>${SITE_CONFIG.address}</span></div>
            </div>
          </div>
          <div>
            <h3>Quick Links</h3>
            <a href="/">Home</a>
            <a href="/about-us">About Us</a>
            <a href="/categories">Categories</a>
            <a href="/products">All Products</a>
            <a href="/bulk-solutions">Bulk Solutions</a>
            <a href="/our-stores">Our Stores</a>
            <a href="/blogs">Blogs & Guides</a>
            <a href="/contact">Contact Us</a>
          </div>
          <div>
            <h3>Product Categories</h3>
            <a href="/categories/cookware">Stainless Steel Cookware</a>
            <a href="/categories/pressure-cookers">Pressure Cookers</a>
            <a href="/categories/non-stick-cookware">Non-Stick Cookware</a>
            <a href="/categories/lpg-gas-stoves">LPG Gas Stoves</a>
            <a href="/categories/mixer-grinders">Mixer & Grinders</a>
            <a href="/categories/electronic-appliances">Electronic Appliances</a>
            <a href="/categories/dinner-sets">Dinner Sets & Dining</a>
            <a href="/categories/combo-gift-sets">Combo Gift Sets</a>
            <a href="/categories/corporate-gifting">Corporate Gifting</a>
          </div>
          <div>
            <h3>Customer Support</h3>
            <a href="/request-quote" onclick="event.preventDefault(); openQuoteModal('Catalogue Request');">Request Catalogue</a>
            <a href="/request-quote" onclick="event.preventDefault(); openQuoteModal('Bulk Wholesale Enquiry');">Bulk Wholesale Enquiry</a>
            <a href="/request-quote" onclick="event.preventDefault(); openQuoteModal('Corporate Gifting');">Corporate Gifting</a>
            <a href="${SITE_CONFIG.whatsappLink}" target="_blank">Direct WhatsApp Assistance</a>
            <h3 style="margin-top:20px;">Direct Dispatch</h3>
            <p style="font-size:12px; margin:0;">Direct factory pricing and rapid dispatch across South India and pan-India.</p>
          </div>
        </div>

        <div class="contact-panel">
          <h3>Request a Catalogue or Bulk Quote</h3>
          <p class="contact-note">Submit your requirements below or contact our sales division directly. We respond within 24 hours.</p>
          <form class="contact-form" id="contact-form">
            <input name="name" placeholder="Your Full Name *" required>
            <input name="phone" type="tel" placeholder="Phone / WhatsApp Number *" required>
            <input name="email" type="email" placeholder="Email Address">
            <input name="subject" placeholder="Product / Enquiry Type (e.g. Tri-Ply Cookware, Bulk Gifting)" required>
            <textarea name="message" placeholder="Tell us your requirements (product models, estimated quantities, delivery destination) *" required></textarea>
            <button class="btn btn-primary" id="submit-btn" type="submit">Send Enquiry ↗</button>
          </form>
          <div class="form-status" role="status"></div>
        </div>

        <div class="footer-bottom">
          <span>© ${new Date().getFullYear()} KTECH Home Appliances. All rights reserved.</span>
          <div style="display:flex; gap:16px;">
            <a href="/privacy-policy" style="color:inherit;">Privacy Policy</a>
            <a href="/terms-of-use" style="color:inherit;">Terms of Use</a>
          </div>
        </div>
      </div>
    </footer>
  `;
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
      message: formData.get('message')?.toString().trim()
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
          const refBadge = result.referenceId ? `<span class="ref-badge">Ref: ${result.referenceId}</span>` : '';
          const waUrl = result.whatsappUrl || `${SITE_CONFIG.whatsappLink}?text=${encodeURIComponent(`Hi KTech, I submitted an enquiry regarding: ${payload.subject}`)}`;

          statusEl.innerHTML = `
            <div>✓ Thank you, <strong>${payload.name}</strong>! Your enquiry has been received successfully. ${refBadge}</div>
            <div style="margin-top:6px; font-size:12px; color:#03685c;">Our team will get back to you via phone or email shortly.</div>
            <div>
              <a href="${waUrl}" target="_blank" class="whatsapp-chat-link">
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
            <a href="${mailUrl}" class="btn btn-outline btn-small" style="background:#fff;">Send via Email App ↗</a>
            <a href="${waUrl}" target="_blank" class="whatsapp-chat-link" style="margin-top:0;">Send via WhatsApp ↗</a>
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

// Check URL hash for modal trigger
if (window.location.hash === '#request-quote' || window.location.hash === '#quote') {
  setTimeout(() => openQuoteModal('Quick Quotation'), 300);
}

// Initialize Mobile Experience & Header Enhancement
function initMobileExperience() {
  enhanceHeader();
  initMobileDrawer();
  initMobileBottomBar();
  initScrollCounters();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initMobileExperience);
} else {
  initMobileExperience();
}
