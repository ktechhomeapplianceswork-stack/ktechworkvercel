/**
 * KTECH Home Appliances - Database Seed Script
 * Populates all 12 official categories, subcategories, products (with standardized Images/ paths & SEO),
 * stores, blogs, page SEO configurations, and default Admin credentials (Admin / Admin).
 */

const db = require('./db');
const { sanitizeFolderSegment, toProductFileBase } = require('./image-helper');

function buildSeededProductPaths(categoryName, productName, extMain, extraExts = []) {
  const catSeg = sanitizeFolderSegment(categoryName);
  const prodSeg = sanitizeFolderSegment(productName);
  const fileBase = toProductFileBase(productName);
  const mainPath = `/Images/${catSeg}/${prodSeg}/${fileBase}${extMain}`;
  const gallery = [mainPath];
  extraExts.forEach((ext, i) => {
    gallery.push(`/Images/${catSeg}/${prodSeg}/${fileBase}_${i + 2}${ext}`);
  });
  return { image: mainPath, gallery: JSON.stringify(gallery) };
}

function seedDatabase() {
  console.log('Seeding KTECH database with 12 official categories, standardized Images/, and SEO data...');

  db.ensureDefaultAdminUser();

  // 1. Settings
  const settings = [
    ['company_name', 'KTECH Home Appliances'],
    ['tagline', 'Quality Kitchen Solutions for Everyday Living'],
    ['phone', '+91 77088 78603'],
    ['phone_raw', '917708878603'],
    ['whatsapp', '+91 77088 78603'],
    ['whatsapp_link', 'https://wa.me/917708878603'],
    ['email', 'sales@ktechappliances.com'],
    ['address', 'KTech Factory & Direct Dispatch Hub, Coimbatore, Tamil Nadu 641001'],
    ['experience_years', '21+'],
    ['products_count', '500+'],
    ['happy_customers', '10,000+'],
    ['retail_partners', '500+'],
    ['corporate_clients', '250+']
  ];

  const insertSetting = db.prepare(`
    INSERT INTO settings (key, value, updated_at)
    VALUES (?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
  `);
  settings.forEach(([k, v]) => insertSetting.run(k, v));

  // Clean existing catalogue tables cleanly while preserving enquiries, quotes, and users
  db.exec('DELETE FROM products;');
  db.exec('DELETE FROM subcategories;');
  db.exec('DELETE FROM categories;');

  // 2. The 12 Official Categories (Images stored in /Images/categories/)
  const categories = [
    {
      id: 'cookware',
      name: 'Cookware',
      slug: 'cookware',
      description: 'Heavy-gauge food-grade stainless steel pots, kadais, saucepans, and cooking vessels engineered for lasting performance.',
      image: '/Images/categories/Cookware.png',
      featured: 1,
      order_num: 1,
      seo_title: 'Stainless Steel Cookware | Wholesale & Retail Kitchen Pots - KTECH',
      seo_description: 'Shop KTECH heavy-gauge stainless steel cookware, deep kadais, pots, and saucepans. Built with SS 304 steel for daily Indian cooking and bulk B2B supply.',
      seo_keywords: 'stainless steel cookware, ktech cookware, ss 304 cooking pots, wholesale cookware india'
    },
    {
      id: 'nonstick',
      name: 'Non-Stick Cookware',
      slug: 'non-stick-cookware',
      description: 'Multi-layer granite and scratch-resistant non-stick fry pans, kadai, and dosa tawas with ergonomic cool-touch handles.',
      image: '/Images/categories/Non-Stick_Cookware.jpg',
      featured: 1,
      order_num: 2,
      seo_title: 'Non-Stick Granite Cookware, Tawas & Fry Pans - KTECH Home Appliances',
      seo_description: 'Explore PFOA-free 5-layer granite non-stick cookware, dosa tawas, and fry pans from KTECH. Induction and gas compatible kitchen essentials.',
      seo_keywords: 'non stick cookware, granite dosa tawa, non stick fry pan, PFOA free cookware'
    },
    {
      id: 'triply-cookware',
      name: 'Tri-Ply Cookware',
      slug: 'tri-ply-cookware',
      description: '3-layer bonded technology with SS 304 interior, aluminium heat core, and magnetic induction base for uniform, hotspot-free cooking.',
      image: '/Images/categories/Tri-Ply_Cookware.jpg',
      featured: 1,
      order_num: 3,
      seo_title: 'Tri-Ply Stainless Steel Cookware & Pressure Cookers - KTECH',
      seo_description: 'Premium 3-ply stainless steel clad kadais, fry pans, handis, and pressure cookers with uniform heat distribution and 5-10 year warranties.',
      seo_keywords: 'triply cookware, tri ply pressure cooker, triply kadai, stainless steel 3 ply'
    },
    {
      id: 'gas-stoves',
      name: 'LPG Gas Stoves',
      slug: 'lpg-gas-stoves',
      description: 'High-thermal efficiency 2, 3, and 4 burner gas stoves with shatterproof toughened glass tops and heavy forged brass burners.',
      image: '/Images/categories/LPG_Gas_Stoves.jpg',
      featured: 1,
      order_num: 4,
      seo_title: 'Toughened Glass LPG Gas Stoves (2, 3 & 4 Burner) - KTECH',
      seo_description: 'ISI-certified toughened glass LPG gas stoves featuring heavy forged brass burners, spill-proof drip trays, and direct factory bulk pricing.',
      seo_keywords: 'lpg gas stove, 3 burner glass gas stove, brass burner cooktop, ktech gas stove'
    },
    {
      id: 'mixer-grinders',
      name: 'Mixer & Grinders',
      slug: 'mixer-grinders',
      description: 'Powerful 500W to 1000W 100% copper motor mixer grinders and tabletop wet grinders with heavy-gauge stainless steel jars.',
      image: '/Images/categories/Mixer_Grinders.jpg',
      featured: 1,
      order_num: 5,
      seo_title: 'Heavy Duty Copper Motor Mixer Grinders & Wet Grinders - KTECH',
      seo_description: 'High-torque 100% copper motor mixer grinders (500W-1000W) and tabletop wet grinders designed for South Indian kitchens and bulk trade.',
      seo_keywords: 'mixer grinder 750w, copper motor mixer, wet grinder, ktech mixer grinder'
    },
    {
      id: 'appliances',
      name: 'Electronic Appliances',
      slug: 'electronic-appliances',
      description: 'Energy-saving electric kettles, preset induction cooktops, food processors, and modern electrical kitchen aids.',
      image: '/Images/categories/Electronic_Appliances.jpg',
      featured: 1,
      order_num: 6,
      seo_title: 'Electronic Kitchen Appliances | Induction Cooktops & Kettles - KTECH',
      seo_description: 'Modern energy-efficient kitchen electricals including 2000W induction cooktops, cordless SS electric kettles, and irons from KTECH.',
      seo_keywords: 'induction cooktop, stainless steel electric kettle, electronic kitchen appliances'
    },
    {
      id: 'dining-serving',
      name: 'Dining & Serving',
      slug: 'dining-serving',
      description: 'Double-walled insulated hotpot casseroles, thermal food warmers, serving bowls, and elegant tableware.',
      image: '/Images/categories/Dining_Serving.jpg',
      featured: 1,
      order_num: 7,
      seo_title: 'Insulated Casseroles, Hotpots & Serving Ware - KTECH Home Appliances',
      seo_description: 'Double-wall PUF insulated hotpot casseroles and food-grade SS 304 serving bowls engineered to retain heat for hours.',
      seo_keywords: 'insulated casserole, stainless steel hotpot, dining serving set, ktech hotpot'
    },
    {
      id: 'dinner-sets',
      name: 'Dinner Sets',
      slug: 'dinner-sets',
      description: 'Mirror-finish stainless steel family dinner services, royal thali sets, serving bowls, and dining accessories.',
      image: '/Images/categories/Dinner_Sets.png',
      featured: 1,
      order_num: 8,
      seo_title: 'Stainless Steel Family Dinner Sets & Royal Thalis - KTECH',
      seo_description: 'Rust-proof mirror-polished stainless steel dinner sets (24 to 51 pieces) crafted for everyday dining and memorable wedding gifting.',
      seo_keywords: 'stainless steel dinner set, 32 piece dinner set, royal thali set, wedding gift dinner set'
    },
    {
      id: 'drinkware',
      name: 'Drinkware',
      slug: 'drinkware',
      description: 'Food-grade stainless steel vacuum insulated bottles, thermal flasks, tumblers, and beverage serving jugs.',
      image: '/Images/categories/Drinkware.jpg',
      featured: 1,
      order_num: 9,
      seo_title: 'Vacuum Flasks, Steel Water Bottles & Tumblers - KTECH Drinkware',
      seo_description: 'BPA-free SS 304 vacuum insulated flasks (24h retention), water bottles, and heavy-gauge steel tumbler sets for retail and corporate gifting.',
      seo_keywords: 'vacuum thermal flask, stainless steel water bottle, steel tumbler set, ktech drinkware'
    },
    {
      id: 'combo-gifts',
      name: 'Combo Gift Sets',
      slug: 'combo-gift-sets',
      description: 'Curated home and kitchenware combination sets packed in premium gift-ready presentation boxes.',
      image: '/Images/categories/Combo_Gift_Sets.jpg',
      featured: 1,
      order_num: 10,
      seo_title: 'Kitchen Combo Gift Sets for Weddings & Corporate Events - KTECH',
      seo_description: 'Curated multi-piece kitchenware and cookware combo boxes ready for wedding return gifts, employee rewards, and dealer schemes.',
      seo_keywords: 'kitchen combo gift set, wedding return gifts cookware, corporate gifting kitchenware'
    },
    {
      id: 'festival-gifts',
      name: 'Festival Gift Packs',
      slug: 'festival-gift-packs',
      description: 'High-demand festive bundles and celebration packs for Diwali, Pongal, weddings, and institutional employee gifting.',
      image: '/Images/categories/Festival_Gift_Packs.jpg',
      featured: 1,
      order_num: 11,
      seo_title: 'Diwali & Pongal Corporate Festival Gift Packs - KTECH Bulk Supply',
      seo_description: 'Bulk Diwali hampers, Pongal cookware packs, and custom-branded festival appliance sets directly from KTECH Coimbatore dispatch hub.',
      seo_keywords: 'diwali corporate gifts, festival gift packs kitchenware, pongal gifts bulk'
    },
    {
      id: 'value-series',
      name: 'Value Series',
      slug: 'value-series',
      description: 'High-utility, budget-friendly everyday kitchen essentials and cookware delivering proven KTECH durability.',
      image: '/Images/categories/Value_Series.jpg',
      featured: 1,
      order_num: 12,
      seo_title: 'Value Series Economical Everyday Cookware & Cookers - KTECH',
      seo_description: 'High-utility, budget-friendly ISI-certified pressure cookers and everyday kitchen cookware built for wholesale and value retail.',
      seo_keywords: 'value series cookware, affordable pressure cooker, wholesale kitchenware coimbatore'
    }
  ];

  const insertCategory = db.prepare(`
    INSERT INTO categories (id, name, slug, description, image, featured, order_num, seo_title, seo_description, seo_keywords)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      slug = excluded.slug,
      description = excluded.description,
      image = excluded.image,
      featured = excluded.featured,
      order_num = excluded.order_num,
      seo_title = excluded.seo_title,
      seo_description = excluded.seo_description,
      seo_keywords = excluded.seo_keywords
  `);

  categories.forEach(c =>
    insertCategory.run(c.id, c.name, c.slug, c.description, c.image, c.featured, c.order_num, c.seo_title, c.seo_description, c.seo_keywords)
  );

  // 2.1 Subcategories
  const subcategories = [
    { id: 'sub-ss-cookware', category_id: 'cookware', name: 'Stainless Steel Cookware', slug: 'stainless-steel-cookware', description: 'Heavy gauge food-grade stainless steel pots, pans, and kadais.', image: '/Images/categories/Cookware.png', order_num: 1 },
    { id: 'sub-ss-kadai', category_id: 'cookware', name: 'Stainless Steel Kadai', slug: 'stainless-steel-kadai', description: 'Deep stainless steel frying and cooking kadais with sturdy handles.', image: '/Images/categories/Cookware.png', order_num: 2 },
    { id: 'sub-pots-pans', category_id: 'cookware', name: 'Pots & Saucepans', slug: 'pots-and-saucepans', description: 'Everyday milk pans, tea saucepans, and deep fry pans.', image: '/Images/categories/Cookware.png', order_num: 3 },
    { id: 'sub-cookware-sets', category_id: 'cookware', name: 'Cookware Sets', slug: 'cookware-sets', description: 'Complete multi-piece culinary collections for modern homes.', image: '/Images/categories/Cookware.png', order_num: 4 },

    { id: 'sub-frying-pans', category_id: 'nonstick', name: 'Frying Pans', slug: 'frying-pans', description: 'Granite coated and non-stick fry pans for low-oil sauteing.', image: '/Images/categories/Non-Stick_Cookware.jpg', order_num: 1 },
    { id: 'sub-non-stick-tawa', category_id: 'nonstick', name: 'Non-Stick Tawa', slug: 'non-stick-tawa', description: 'Smooth concave and flat tawas for crispy dosas and rotis.', image: '/Images/categories/Non-Stick_Cookware.jpg', order_num: 2 },
    { id: 'sub-non-stick-kadai', category_id: 'nonstick', name: 'Non-Stick Kadai', slug: 'non-stick-kadai', description: 'Deep non-stick kadai with glass lids for curries and deep frying.', image: '/Images/categories/Non-Stick_Cookware.jpg', order_num: 3 },
    { id: 'sub-non-stick-sets', category_id: 'nonstick', name: 'Non-Stick Cookware Sets', slug: 'non-stick-cookware-sets', description: 'Coordinated granite and marble non-stick combinations.', image: '/Images/categories/Non-Stick_Cookware.jpg', order_num: 4 },

    { id: 'sub-triply-kadai', category_id: 'triply-cookware', name: 'Tri-Ply Kadai', slug: 'tri-ply-kadai', description: 'Tri-ply stainless steel deep kadai with cast handles and glass/SS lid.', image: '/Images/categories/Sub_Tri-Ply_Kadai.jpg', order_num: 1 },
    { id: 'sub-triply-pans', category_id: 'triply-cookware', name: 'Tri-Ply Fry Pans & Saucepans', slug: 'tri-ply-fry-pans', description: 'Sandwich clad fry pans and saucepans with rapid heat conduction.', image: '/Images/categories/Sub_Tri-Ply_Kadai.jpg', order_num: 2 },
    { id: 'sub-triply-cookers', category_id: 'triply-cookware', name: 'Tri-Ply Pressure Cookers', slug: 'tri-ply-pressure-cookers', description: '3-layer stainless steel and aluminium core pressure vessels.', image: '/Images/categories/Tri-Ply_Cookware.jpg', order_num: 3 },
    { id: 'sub-triply-tasra', category_id: 'triply-cookware', name: 'Tri-Ply Tasra & Handi', slug: 'tri-ply-tasra-handi', description: 'Traditional Indian cooking handis and tasras in modern tri-ply build.', image: '/Images/categories/Sub_Tri-Ply_Kadai.jpg', order_num: 4 },

    { id: 'sub-two-burner', category_id: 'gas-stoves', name: 'Two-Burner Gas Stoves', slug: 'two-burner-gas-stoves', description: 'Compact toughened glass and stainless steel 2-burner cooktops.', image: '/Images/categories/LPG_Gas_Stoves.jpg', order_num: 1 },
    { id: 'sub-three-burner', category_id: 'gas-stoves', name: 'Three-Burner Gas Stoves', slug: 'three-burner-gas-stoves', description: 'Spacious 3-burner gas stoves with tri-pin brass burners.', image: '/Images/categories/LPG_Gas_Stoves.jpg', order_num: 2 },
    { id: 'sub-four-burner', category_id: 'gas-stoves', name: 'Four-Burner Gas Stoves', slug: 'four-burner-gas-stoves', description: 'High-capacity 4-burner designer stoves for large families.', image: '/Images/categories/LPG_Gas_Stoves.jpg', order_num: 3 },

    { id: 'sub-mixer-grinders', category_id: 'mixer-grinders', name: 'Mixer Grinders', slug: 'mixer-grinders-sub', description: '500W, 750W and 1000W copper motor mixer grinders.', image: '/Images/categories/Mixer_Grinders.jpg', order_num: 1 },
    { id: 'sub-wet-grinders', category_id: 'mixer-grinders', name: 'Wet Grinders', slug: 'wet-grinders', description: 'Tabletop and tilting stone wet grinders for idli/dosa batter.', image: '/Images/categories/Mixer_Grinders.jpg', order_num: 2 },
    { id: 'sub-jars-accessories', category_id: 'mixer-grinders', name: 'Mixer Jars & Accessories', slug: 'mixer-jars-and-accessories', description: 'Heavy-gauge stainless steel jars, domes, and replacement blades.', image: '/Images/categories/Mixer_Grinders.jpg', order_num: 3 },

    { id: 'sub-electric-kettles', category_id: 'appliances', name: 'Electric Kettles', slug: 'electric-kettles', description: 'Fast boiling cordless stainless steel electric kettles.', image: '/Images/categories/Electronic_Appliances.jpg', order_num: 1 },
    { id: 'sub-induction-cooktops', category_id: 'appliances', name: 'Induction Cooktops', slug: 'induction-cooktops', description: 'Energy-efficient induction cooktops with Indian preset menus.', image: '/Images/categories/Electronic_Appliances.jpg', order_num: 2 },
    { id: 'sub-electric-irons', category_id: 'appliances', name: 'Electric Irons', slug: 'electric-irons', description: 'Heavyweight dry and steam irons with non-stick soleplates.', image: '/Images/categories/Electronic_Appliances.jpg', order_num: 3 },
    { id: 'sub-other-appliances', category_id: 'appliances', name: 'Kitchen Electrical Aids', slug: 'kitchen-electrical-aids', description: 'Food processors, hand blenders, and modern electrical tools.', image: '/Images/categories/Electronic_Appliances.jpg', order_num: 4 },

    { id: 'sub-casseroles-hotpots', category_id: 'dining-serving', name: 'Insulated Hotpots & Casseroles', slug: 'hotpots-and-casseroles', description: 'Ribbed and mirror-finish thermal hotpots for hot dining.', image: '/Images/categories/Dining_Serving.jpg', order_num: 1 },
    { id: 'sub-serving-bowls', category_id: 'dining-serving', name: 'Serving Bowls & Tableware', slug: 'serving-bowls', description: 'Deep food-grade serving bowls with matching lids and ladles.', image: '/Images/categories/Dining_Serving.jpg', order_num: 2 },
    { id: 'sub-serving-accessories', category_id: 'dining-serving', name: 'Serving Accessories', slug: 'serving-accessories', description: 'Stainless steel ladles, platters, and table servers.', image: '/Images/categories/Dining_Serving.jpg', order_num: 3 },

    { id: 'sub-ss-dinner-sets', category_id: 'dinner-sets', name: 'Stainless Steel Dinner Sets', slug: 'stainless-steel-dinner-sets', description: '24, 32, and 51 piece mirror-finish family dinner services.', image: '/Images/categories/Dinner_Sets.png', order_num: 1 },
    { id: 'sub-royal-thali-sets', category_id: 'dinner-sets', name: 'Royal Thali Sets', slug: 'royal-thali-sets', description: 'Traditional South Indian dining thali sets with katoris.', image: '/Images/categories/Dinner_Sets.png', order_num: 2 },

    { id: 'sub-insulated-flasks', category_id: 'drinkware', name: 'Vacuum Insulated Flasks', slug: 'vacuum-insulated-flasks', description: '24-hour hot & cold thermal flasks in SS 304 food-grade steel.', image: '/Images/categories/Sub_Drinkware_Flask.jpg', order_num: 1 },
    { id: 'sub-water-bottles', category_id: 'drinkware', name: 'Stainless Steel Water Bottles', slug: 'ss-water-bottles', description: 'Single wall and double wall leakproof everyday water bottles.', image: '/Images/categories/Sub_Drinkware_Flask.jpg', order_num: 2 },
    { id: 'sub-tumbler-sets', category_id: 'drinkware', name: 'Stainless Steel Tumbler Sets', slug: 'tumbler-sets', description: 'Heavy-gauge drinking glasses, tumblers, and water jugs.', image: '/Images/categories/Drinkware.jpg', order_num: 3 },

    { id: 'sub-kitchen-combos', category_id: 'combo-gifts', name: 'Kitchen Combo Sets', slug: 'kitchen-combo-sets', description: 'Curated combinations of cookware, casseroles, and appliances.', image: '/Images/categories/Combo_Gift_Sets.jpg', order_num: 1 },
    { id: 'sub-cookware-gift-sets', category_id: 'combo-gifts', name: 'Cookware Gift Sets', slug: 'cookware-gift-sets', description: 'Premium non-stick and steel sets packed for wedding gifting.', image: '/Images/categories/Combo_Gift_Sets.jpg', order_num: 2 },

    { id: 'sub-diwali-packs', category_id: 'festival-gifts', name: 'Diwali Celebration Bundles', slug: 'diwali-celebration-bundles', description: 'High-utility kitchen combos for Diwali festive distribution.', image: '/Images/categories/Festival_Gift_Packs.jpg', order_num: 1 },
    { id: 'sub-pongal-packs', category_id: 'festival-gifts', name: 'Pongal Festival Packs', slug: 'pongal-festival-packs', description: 'Traditional brass and stainless steel harvest festival sets.', image: '/Images/categories/Festival_Gift_Packs.jpg', order_num: 2 },

    { id: 'sub-value-cookers', category_id: 'value-series', name: 'Value Series Pressure Cookers', slug: 'value-pressure-cookers', description: 'Dependable, ISI-certified everyday pressure cookers.', image: '/Images/categories/Value_Series.jpg', order_num: 1 },
    { id: 'sub-value-cookware', category_id: 'value-series', name: 'Value Series Cookware', slug: 'value-cookware', description: 'Everyday budget-conscious aluminium and stainless pots and pans.', image: '/Images/categories/Sub_Value_Cookware.jpg', order_num: 2 }
  ];

  const insertSubcategory = db.prepare(`
    INSERT INTO subcategories (id, category_id, name, slug, description, image, order_num)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      category_id = excluded.category_id,
      name = excluded.name,
      slug = excluded.slug,
      description = excluded.description,
      image = excluded.image,
      order_num = excluded.order_num
  `);
  subcategories.forEach(s => insertSubcategory.run(s.id, s.category_id, s.name, s.slug, s.description, s.image, s.order_num));

  const catNameById = Object.fromEntries(categories.map(c => [c.id, c.name]));

  // 3. Products across all 12 categories (strictly organized in /Images/<Category>/<Product Name>/<Product_name>.ext)
  const rawProducts = [
    {
      id: 'prod-01',
      name: 'KTECH 750W Heavy Duty Mixer Grinder with 3 SS Jars',
      slug: 'ktech-750w-heavy-duty-mixer-grinder',
      sku: 'KT-MG-750',
      category_id: 'mixer-grinders',
      subcategory_id: 'sub-mixer-grinders',
      short_description: 'Pure 100% copper motor mixer grinder with 3 heavy stainless steel jars for wet, dry and chutney grinding.',
      full_description: 'Designed for South Indian cooking and heavy-duty daily tasks, the KTECH 750W Mixer Grinder features an overload protector, air-channel cooling technology, and precision-engineered razor-sharp stainless steel blades.',
      extMain: '.jpg',
      extraExts: ['.jpg'],
      specifications: JSON.stringify({
        'Motor Power': '750 Watts Pure Copper Motor',
        'Speed Settings': '3 Speed Control with Incher Pulse Function',
        'Jars Included': '3 SS Jars (1.5L Wet, 1.0L Dry, 0.4L Chutney)',
        'Blade Material': 'Food Grade Stainless Steel 304',
        'Safety': 'Overload Protector with Reset Button',
        'Warranty': '2 Years Manufacturer Warranty'
      }),
      features: JSON.stringify([
        '100% Copper Heavy Duty Motor',
        'Air Channel Cooling Technology',
        'Leakproof Flow-Breaker Jars',
        'Anti-Skid Vacuum Rubber Feet'
      ]),
      variants: JSON.stringify(['Teal & White', 'Gloss Black', 'Silver Grey']),
      featured: 1,
      seo_title: 'KTECH 750W Heavy Duty Mixer Grinder with 3 SS Jars | Copper Motor',
      seo_description: 'Buy or enquire bulk for KTECH 750W Pure Copper Motor Mixer Grinder with 3 heavy-gauge SS 304 jars. Ideal for South Indian wet grinding & chutney.',
      seo_keywords: '750w mixer grinder, ktech mixer grinder, copper motor mixer 3 jars, heavy duty mixer south india',
      image_alt: 'KTECH 750W Heavy Duty Mixer Grinder with 3 Stainless Steel Jars'
    },
    {
      id: 'prod-02',
      name: 'KTECH 3-Piece Granite Finish Non-Stick Cookware Set',
      slug: 'ktech-3-piece-granite-non-stick-cookware-set',
      sku: 'KT-NS-3PC',
      category_id: 'nonstick',
      subcategory_id: 'sub-non-stick-sets',
      short_description: 'Tough 5-layer scratch resistant granite non-stick set including Kadai with glass lid, Dosa Tawa, and Fry Pan.',
      full_description: 'Cook delicious meals with minimal oil. The KTECH Granite Cookware collection features an induction and gas compatible spiral base, heavy-gauge virgin aluminium body, and soft-touch heat-resistant bakelite handles.',
      extMain: '.jpg',
      extraExts: ['.jpg'],
      specifications: JSON.stringify({
        'Coating': '5-Layer German Greblon Non-Stick Coating',
        'Thickness': '3.2 mm Heavy Gauge Body',
        'Base': 'Induction & Gas Stove Compatible',
        'Items Included': '24cm Kadai + Glass Lid, 28cm Dosa Tawa, 24cm Fry Pan',
        'PFOA Free': '100% PFOA & Heavy Metal Free',
        'Warranty': '1 Year Warranty'
      }),
      features: JSON.stringify([
        '5-Layer Scratch Resistant Coating',
        'Requires 80% Less Cooking Oil',
        'Ergonomic Soft-Touch Handles',
        'Induction & Gas Friendly Base'
      ]),
      variants: JSON.stringify(['Granite Grey', 'Granite Red', 'Granite Green']),
      featured: 1,
      seo_title: 'KTECH 3-Piece Granite Non-Stick Cookware Set (Kadai, Tawa, Pan)',
      seo_description: 'PFOA-free 5-layer German Greblon granite non-stick cookware set with 24cm Kadai, 28cm Dosa Tawa, and 24cm Fry Pan. Gas & induction compatible.',
      seo_keywords: '3 piece non stick cookware set, granite cookware kadai tawa, PFOA free non stick set',
      image_alt: 'KTECH 3-Piece Granite Finish Non-Stick Cookware Set in Teal'
    },
    {
      id: 'prod-03',
      name: 'KTECH 3-Burner Toughened Glass Top LPG Gas Stove',
      slug: 'ktech-3-burner-toughened-glass-lpg-gas-stove',
      sku: 'KT-GS-3B',
      category_id: 'gas-stoves',
      subcategory_id: 'sub-three-burner',
      short_description: '7mm shatterproof toughened black glass cooktop with high thermal efficiency forged brass burners.',
      full_description: 'Engineered for Indian homes and modern kitchen countertops. Features spill-proof stainless steel drip trays, high-precision brass gas valves for smooth flame regulation, and sturdy powder-coated pan supports.',
      extMain: '.jpg',
      extraExts: [],
      specifications: JSON.stringify({
        'Burners': '3 Tri-Pin Forged Brass Burners (1 Small, 1 Medium, 1 Jumbo)',
        'Top Material': '7mm Thermal Shatterproof Toughened Glass',
        'Ignition': 'Manual Rotary High-Precision Valve',
        'Body': 'Rust-Resistant Powder Coated Base Frame',
        'Pan Support': 'Heavy-Gauge Euro-Coated Pan Supports',
        'Certification': 'ISI Certified for LPG'
      }),
      features: JSON.stringify([
        'High Thermal Efficiency Brass Burners',
        'Easy-Clean Shatterproof Glass Top',
        '360° Revolving Gas Inlet Nozzle',
        'Sturdy Non-Slip Rubber Base'
      ]),
      variants: JSON.stringify(['Black Glass 3-Burner', 'Black Glass 2-Burner', 'Black Glass 4-Burner']),
      featured: 1,
      seo_title: 'KTECH 3-Burner Toughened Glass LPG Gas Stove | Brass Burners',
      seo_description: 'ISI-certified 3-burner LPG gas stove with 7mm shatterproof black glass top and heavy tri-pin forged brass burners.',
      seo_keywords: '3 burner glass gas stove, lpg gas stove brass burner, isi certified gas stove',
      image_alt: 'KTECH 3-Burner Toughened Glass Top LPG Gas Stove'
    },
    {
      id: 'prod-04',
      name: 'KTECH 32-Piece Stainless Steel Royal Family Dinner Set',
      slug: 'ktech-32-piece-stainless-steel-royal-dinner-set',
      sku: 'KT-DS-32',
      category_id: 'dinner-sets',
      subcategory_id: 'sub-ss-dinner-sets',
      short_description: 'Complete 32-piece food-grade mirror polish stainless steel dinner service set for 6 persons.',
      full_description: 'Crafted from premium 200/304 series heavy-gauge stainless steel with high mirror luster. Resistant to corrosion and dents, perfect for everyday family dining as well as wedding and housewarming gifts.',
      extMain: '.jpg',
      extraExts: [],
      specifications: JSON.stringify({
        'Material': 'Food Grade Heavy Gauge Stainless Steel',
        'Finish': 'Ultra Mirror Polish',
        'Set Count': '32 Pieces (6 Dinner Plates, 6 Side Plates, 12 Bowls, 6 Tumblers, 2 Serving Spoons)',
        'Dishwasher Safe': '100% Dishwasher Safe',
        'Packaging': 'Deluxe Printed Gift Box'
      }),
      features: JSON.stringify([
        'Rust-Proof Food Grade Steel',
        'Smooth Rolled Edges for Comfort',
        'Ideal for Gifting & Everyday Meals',
        'Stackable Space-Saving Design'
      ]),
      variants: JSON.stringify(['32-Piece Set', '24-Piece Set', '51-Piece Grand Set']),
      featured: 1,
      seo_title: 'KTECH 32-Piece Stainless Steel Family Dinner Set | Mirror Polish',
      seo_description: '32-piece rust-proof food-grade stainless steel royal dinner service for 6 persons. Ideal for daily meals, wedding gifts & wholesale supply.',
      seo_keywords: '32 piece dinner set, stainless steel dinner set, family dinner set steel gift box',
      image_alt: 'KTECH 32-Piece Stainless Steel Royal Family Dinner Set'
    },
    {
      id: 'prod-05',
      name: 'KTECH 5-Piece Kitchen Combo Gift Set in Presentation Box',
      slug: 'ktech-5-piece-kitchen-combo-gift-set',
      sku: 'KT-CG-5PC',
      category_id: 'combo-gifts',
      subcategory_id: 'sub-kitchen-combos',
      short_description: 'Curated combination of insulated casserole, non-stick tawa, saucepan, and kitchen essentials.',
      full_description: 'An all-in-one kitchen starter combo designed for celebrations, wedding gifts, and promotional gifting. Includes essential daily cookware and insulated dining ware made with top-tier materials.',
      extMain: '.jpg',
      extraExts: [],
      specifications: JSON.stringify({
        'Set Contents': '1x Insulated Hotpack, 1x Non-Stick Tawa, 1x SS Saucepan, 2x Serving Accessories',
        'Material Combination': 'Stainless Steel & Non-Stick Aluminium',
        'Packaging': 'High-Durability Laminated Gift Box',
        'Customization': 'Corporate Branding & Custom Sleeves Available for Bulk Orders'
      }),
      features: JSON.stringify([
        'Ready-to-Gift Luxury Packaging',
        'Practical Everyday Kitchen Mix',
        'Lightweight Yet Sturdy Build',
        'Direct Factory Wholesale Pricing'
      ]),
      variants: JSON.stringify(['Standard 5-Piece', 'Deluxe 7-Piece']),
      featured: 1,
      seo_title: 'KTECH 5-Piece Kitchen Combo Gift Set | Corporate & Wedding Gifting',
      seo_description: 'Curated 5-piece kitchen gift combo featuring insulated casserole, non-stick tawa, and SS saucepan in presentation gift box.',
      seo_keywords: 'kitchen combo gift set, wedding return gift cookware, corporate gift set 5 piece',
      image_alt: 'KTECH 5-Piece Kitchen Combo Gift Set in Presentation Box'
    },
    {
      id: 'prod-06',
      name: 'KTECH 2000W Preset Induction Cooktop & 1.8L Electric Kettle',
      slug: 'ktech-2000w-induction-cooktop-electric-kettle',
      sku: 'KT-EA-2000',
      category_id: 'appliances',
      subcategory_id: 'sub-induction-cooktops',
      short_description: 'High-speed electromagnetic induction cooktop with Indian preset menus and rapid-boil cordless electric kettle.',
      full_description: 'Save cooking gas and cut boiling time in half with this energy-efficient duo. The induction cooktop features touch control with auto-shutoff safety, paired with a food-grade 1.8L stainless steel auto-cut electric kettle.',
      extMain: '.jpg',
      extraExts: [],
      specifications: JSON.stringify({
        'Induction Power': '2000 Watts Fast Heating',
        'Presets': '8 Indian Cooking Menu Presets (Dosa, Roti, Milk, Curry, etc.)',
        'Kettle Capacity': '1.8 Litres SS 304 Interior',
        'Safety': 'Voltage Fluctuation Protection & Dry-Boil Auto Cutoff',
        'Cord Length': '1.2 Metres Heavy Duty Copper Cord'
      }),
      features: JSON.stringify([
        'Dual High-Utility Appliance Combo',
        'Fast Heating with 90% Thermal Transfer',
        'Cool-Touch Exterior on Kettle',
        'Child Lock & Timer on Induction'
      ]),
      variants: JSON.stringify(['Induction + Kettle Set', 'Induction Solo', 'Kettle Solo']),
      featured: 1,
      seo_title: 'KTECH 2000W Preset Induction Cooktop & 1.8L Electric Kettle',
      seo_description: 'Save gas with KTECH 2000W Indian preset induction cooktop and 1.8L SS 304 rapid-boil cordless electric kettle.',
      seo_keywords: '2000w induction cooktop, 1.8l electric kettle, ktech electronic kitchen appliances',
      image_alt: 'KTECH 2000W Induction Cooktop and 1.8L Electric Kettle'
    },
    {
      id: 'prod-07',
      name: 'KTECH 5L Tri-Ply Stainless Steel Pressure Cooker (Inner Lid)',
      slug: 'ktech-5l-tri-ply-stainless-steel-pressure-cooker',
      sku: 'KT-PC-SS5',
      category_id: 'triply-cookware',
      subcategory_id: 'sub-triply-cookers',
      short_description: '3-layer clad stainless steel and aluminium core pressure cooker for 20% faster and safe cooking.',
      full_description: 'Crafted with a sandwich of SS 304 interior, aluminium core, and magnetic SS 430 exterior base. Eliminates hot spots, retains vitamins, and handles pressure with a precision weight valve and gasket release system.',
      extMain: '.jpg',
      extraExts: ['.jpg'],
      specifications: JSON.stringify({
        'Capacity': '5.0 Litres (Available in 2L, 3L, 5L, 7.5L)',
        'Construction': 'Tri-Ply Base to Rim (SS 304 + Alu Core + SS 430)',
        'Lid Type': 'Inner Lid Safety Locking System',
        'Base': 'Induction, Gas, Ceramic & Electric Cooktop Compatible',
        'Safety Devices': 'Lead-Free Safety Valve, Precision Vent Weight, Gasket Release'
      }),
      features: JSON.stringify([
        'Tri-Ply Base to Rim Uniform Heating',
        'Zero Food Burning / Sticking',
        'Heavy Gauge Ergonomic Stay-Cool Handles',
        '5 Years Manufacturer Replacement Warranty'
      ]),
      variants: JSON.stringify(['3 Litre', '5 Litre', '7.5 Litre']),
      featured: 1,
      seo_title: 'KTECH 5L Tri-Ply Stainless Steel Pressure Cooker | Induction Safe',
      seo_description: 'Shop KTECH 5L Tri-Ply SS 304 inner-lid pressure cooker with aluminium core for uniform heating, induction compatibility & 5-year warranty.',
      seo_keywords: '5l tri ply pressure cooker, stainless steel inner lid cooker, induction pressure cooker',
      image_alt: 'KTECH 5L Tri-Ply Stainless Steel Inner Lid Pressure Cooker'
    },
    {
      id: 'prod-08',
      name: 'KTECH Executive Corporate & Festive Gifting Hamper',
      slug: 'ktech-executive-corporate-festive-gifting-hamper',
      sku: 'KT-BG-CORP',
      category_id: 'festival-gifts',
      subcategory_id: 'sub-diwali-packs',
      short_description: 'Premium curated executive kitchenware boxes designed for employee rewards, clients, and festival celebrations.',
      full_description: 'From Diwali corporate hampers to festive annual bonuses, KTECH supplies ready-to-dispatch gift sets directly from our Coimbatore hub. Custom branding, corporate logo engraving, and special packaging options available for orders of 50+ units.',
      extMain: '.jpg',
      extraExts: ['.jpg'],
      specifications: JSON.stringify({
        'Min Order Quantity': '50 Units for Custom Branding',
        'Customization': 'Laser Logo Engraving, Custom Outer Sleeve, Greeting Card',
        'Dispatch Lead Time': '3-7 Business Days across South India',
        'Packaging': 'Rigid Magnetic Flip Box with Velvet / Satin Insert',
        'GST Invoice': 'B2B GST Compliant Invoicing Provided'
      }),
      features: JSON.stringify([
        'Factory Direct Volume Pricing',
        'Dedicated Corporate Account Manager',
        'PAN India Safe Courier Dispatch',
        'Highest Quality Food Grade Standards'
      ]),
      variants: JSON.stringify(['Gold Tier Hamper', 'Silver Tier Hamper', 'Custom Configuration']),
      featured: 1,
      seo_title: 'KTECH Executive Corporate & Festive Gifting Hamper | Custom Logo',
      seo_description: 'Order factory-direct custom-branded corporate gift hampers and kitchenware boxes for employees, clients, Diwali & Pongal with GST invoicing.',
      seo_keywords: 'corporate gifting hamper, bulk corporate gifts kitchenware, diwali gift boxes with logo',
      image_alt: 'KTECH Executive Corporate and Festive Gifting Boxes'
    },
    {
      id: 'prod-09',
      name: 'KTECH Festive Celebration Kitchen Gift Set with Mixer & Pan',
      slug: 'ktech-festive-celebration-kitchen-gift-set',
      sku: 'KT-FG-FEST',
      category_id: 'festival-gifts',
      subcategory_id: 'sub-diwali-packs',
      short_description: 'Complete festival gift bundle featuring copper motor mixer grinder and multi-purpose non-stick pan.',
      full_description: 'Celebrate Pongal, Diwali, and milestone celebrations with a practical, high-value gift that every household cherishes. Packed in festive vibrant graphics with tamper-evident sealing.',
      extMain: '.jpg',
      extraExts: ['.jpg'],
      specifications: JSON.stringify({
        'Bundle Contents': '1x KTECH 500W/750W Mixer, 1x Granite Tawa, 1x Recipe Book',
        'Packaging': 'Celebration Box with Handle',
        'Bulk Available': 'Volume supply for cooperatives, retail chains and associations',
        'Warranty': 'Individual Product Warranty Cards Included'
      }),
      features: JSON.stringify([
        'High Perceived Gift Value',
        'Long Lasting Household Utility',
        'Factory Direct Price Advantage',
        'Quick Turnaround on Bulk Dispatches'
      ]),
      variants: JSON.stringify(['Festival Standard', 'Festival Premium']),
      featured: 1,
      seo_title: 'KTECH Festive Celebration Gift Set with Mixer & Non-Stick Pan',
      seo_description: 'Complete festival celebration kitchen combo with KTECH copper-motor mixer grinder and granite non-stick tawa in gift pack.',
      seo_keywords: 'festival gift set mixer pan, pongal gift pack, diwali employee appliance bundle',
      image_alt: 'KTECH Festive Celebration Kitchen Gift Set with Mixer Grinder'
    },
    {
      id: 'prod-10',
      name: 'KTECH Heavy Gauge Stainless Steel Cookware Ensemble',
      slug: 'ktech-heavy-gauge-stainless-steel-cookware-ensemble',
      sku: 'KT-CW-SS',
      category_id: 'cookware',
      subcategory_id: 'sub-ss-cookware',
      short_description: 'Heavy gauge food-grade stainless steel cooking ensemble: Deep Kadai, Saucepan, and Cooking Pot.',
      full_description: 'Built for rigorous everyday Indian cooking. Food-grade SS 304 construction ensures food safety, hygienic taste, and zero leaching. Features heavy encapsulated impact-bonded bases and stay-cool riveted handles.',
      extMain: '.png',
      extraExts: ['.jpg'],
      specifications: JSON.stringify({
        'Material': 'Food Grade 18/8 Stainless Steel (AISI 304)',
        'Base': 'Heavy Thermal Encapsulated Induction Base',
        'Handles': 'Double Riveted Heat Resistant Stainless Handles',
        'Dishwasher Safe': '100% Dishwasher Safe',
        'Warranty': '5 Years Warranty'
      }),
      features: JSON.stringify([
        'Even Heat Conduction Without Scorching',
        'Mirror Polished Hygienic Stainless Core',
        'Induction & Gas Stove Friendly',
        'Durable Heavy Wall Gauge'
      ]),
      variants: JSON.stringify(['3-Piece Set', '5-Piece Set']),
      featured: 1,
      seo_title: 'KTECH Heavy Gauge SS 304 Stainless Steel Cookware Set (3 & 5 Piece)',
      seo_description: 'Food-grade 18/8 SS 304 stainless steel cookware ensemble including stockpot, fry pan & saucepan with encapsulated induction base.',
      seo_keywords: 'stainless steel cookware set, ss 304 cookware ensemble, encapsulated induction base cookware',
      image_alt: 'KTECH Heavy Gauge Stainless Steel Cookware Ensemble Set'
    },
    {
      id: 'prod-11',
      name: 'KTECH Insulated Stainless Steel Casserole & Hotpot Serving Set',
      slug: 'ktech-insulated-casserole-hotpot-serving-set',
      sku: 'KT-DS-HOTPOT',
      category_id: 'dining-serving',
      subcategory_id: 'sub-casseroles-hotpots',
      short_description: 'Double-wall PUF insulated food warmer casserole with twist-lock lid keeps rotis, rice, and curries hot for 6+ hours.',
      full_description: 'Designed for gracious everyday serving and family feasts. High-grade mirror-polished stainless steel interior is completely non-reactive and odorless, while the stylish ribbed exterior brings elegance to any dining table.',
      extMain: '.jpg',
      extraExts: ['.jpg'],
      specifications: JSON.stringify({
        'Capacity': '2500 ml & 1500 ml Double Pack',
        'Insulation': 'High-Density Polyurethane Foam (PUF) Thermal Barrier',
        'Interior': 'Food Grade SS 304 Stainless Steel Inner Lining',
        'Thermal Retention': 'Keeps Food Hot or Cold for up to 6 Hours',
        'Locking': 'Ergonomic Twist & Lock Airtight Lid with Steam Escape Guard'
      }),
      features: JSON.stringify([
        'Dual-Tone Ribbed Body for Grip & Style',
        'Airtight Twist Lock Lid Prevents Spills',
        '100% Odor-Free Food Grade Stainless Core',
        'Preserves Freshness, Taste and Aroma'
      ]),
      variants: JSON.stringify(['Pastel Teal 2500ml', 'Pastel Teal 1500ml', 'Twin Pack (1500ml + 2500ml)']),
      featured: 1,
      seo_title: 'KTECH Insulated Stainless Steel Casserole & Hotpot Serving Set',
      seo_description: 'Double-wall PUF insulated hotpot casserole with SS 304 inner lining and twist-lock lid keeps food steaming hot for 6+ hours.',
      seo_keywords: 'insulated hotpot casserole, stainless steel hotbox, ribbed teal casserole',
      image_alt: 'KTECH Insulated Stainless Steel Casserole Hotpot Serving Set'
    },
    {
      id: 'prod-12',
      name: 'KTECH 1000ml Vacuum Insulated Stainless Steel Thermal Flask',
      slug: 'ktech-1000ml-vacuum-insulated-thermal-flask',
      sku: 'KT-DW-FLASK1L',
      category_id: 'drinkware',
      subcategory_id: 'sub-insulated-flasks',
      short_description: 'Double-wall copper coated vacuum flask keeping beverages steaming hot or ice cold for 24 hours.',
      full_description: 'Crafted from 18/8 food-grade SS 304 with advanced copper-plated vacuum technology. Sweat-proof, condensation-free, and leak-proof design perfect for travel, office, bedside, and gym.',
      extMain: '.jpg',
      extraExts: ['.jpg'],
      specifications: JSON.stringify({
        'Capacity': '1000 ml (1 Litre)',
        'Insulation': 'Double Wall Copper Vacuum Insulation',
        'Thermal Retention': '24 Hours Cold / 18 Hours Hot',
        'Material': 'Inner & Outer SS 304 Surgical Grade Steel',
        'Cap': 'Leakproof Push-Button / Screw Cap with Cup Lid'
      }),
      features: JSON.stringify([
        '24h Advanced Thermal Retention',
        '100% BPA Free & Food Safe',
        'Sweat-Free Powder Coated Exterior',
        'Sturdy Retractable Carry Strap'
      ]),
      variants: JSON.stringify(['Metallic Silver 1L', 'Matte Black 1L', '750ml Compact']),
      featured: 1,
      seo_title: 'KTECH 1000ml Vacuum Insulated Stainless Steel Thermal Flask (24H)',
      seo_description: '1L double-wall copper-insulated SS 304 vacuum flask keeping drinks hot 18h / cold 24h. Leakproof, sweat-free & BPA-free.',
      seo_keywords: '1000ml vacuum flask, stainless steel thermos bottle, hot cold flask 24 hours',
      image_alt: 'KTECH 1000ml Vacuum Insulated Stainless Steel Thermal Flask'
    },
    {
      id: 'prod-13',
      name: 'KTECH 6-Piece Heavy Gauge Stainless Steel Tumbler Set',
      slug: 'ktech-6-piece-stainless-steel-tumbler-set',
      sku: 'KT-DW-TUMBLER6',
      category_id: 'drinkware',
      subcategory_id: 'sub-tumbler-sets',
      short_description: 'Classic South Indian mirror-polished dining tumblers in heavy food-grade stainless steel.',
      full_description: 'Traditional yet timeless, these heavy gauge stainless steel drinking glasses are ideal for everyday water, lassi, buttermilk, and filter coffee. Features rolled edges for mouth comfort and unbreakable durability.',
      extMain: '.jpg',
      extraExts: [],
      specifications: JSON.stringify({
        'Quantity': 'Set of 6 Tumblers',
        'Capacity': '350 ml each',
        'Material': 'Food Grade Stainless Steel',
        'Finish': 'High Gloss Mirror Polish',
        'Cleaning': 'Dishwasher Safe & Stain Resistant'
      }),
      features: JSON.stringify([
        'Unbreakable & Dent Resistant',
        'Rolled Comfort Rim Design',
        'Stackable Space-Saving Build',
        'Corrosion & Acid Resistant'
      ]),
      variants: JSON.stringify(['6-Piece Set (350ml)', '12-Piece Family Pack']),
      featured: 1,
      seo_title: 'KTECH 6-Piece Heavy Gauge Stainless Steel Tumbler Set (350ml)',
      seo_description: 'Unbreakable mirror-polished 350ml heavy-gauge stainless steel tumbler glasses for home dining, water, lassi & filter coffee.',
      seo_keywords: 'stainless steel tumbler set, steel water glasses 6 pieces, heavy gauge steel tumbler',
      image_alt: 'KTECH 6-Piece Heavy Gauge Stainless Steel Tumbler Set'
    },
    {
      id: 'prod-14',
      name: 'KTECH Value Series 3L Everyday Pressure Cooker',
      slug: 'ktech-value-series-3l-everyday-pressure-cooker',
      sku: 'KT-VS-PC3L',
      category_id: 'value-series',
      subcategory_id: 'sub-value-cookers',
      short_description: 'High-utility, budget-friendly ISI-certified pressure cooker for fast daily cooking.',
      full_description: 'The KTECH Value Series delivers proven durability at an economical price point. Made with virgin grade aluminium alloy, precision vent weight, and durable heat-resistant bakelite handles for dependable everyday performance.',
      extMain: '.jpg',
      extraExts: [],
      specifications: JSON.stringify({
        'Capacity': '3.0 Litres (Also in 2L & 5L)',
        'Material': 'Pure Virgin Aluminium Alloy Body',
        'Safety': 'ISI Certified with Metallic Safety Plug & Precision Vent Weight',
        'Base': 'Gas Stove Compatible Thermal Base',
        'Warranty': '2 Years Warranty'
      }),
      features: JSON.stringify([
        'Unbeatable Value for Daily Utility',
        'Rapid & Uniform Heat Distribution',
        'Heavy-Duty Stay-Cool Grip Handles',
        'Reliable Safety Release Mechanism'
      ]),
      variants: JSON.stringify(['3 Litre Outer Lid', '5 Litre Outer Lid']),
      featured: 1,
      seo_title: 'KTECH Value Series 3L Everyday Pressure Cooker | ISI Certified',
      seo_description: 'Affordable ISI-certified 3-litre virgin aluminium pressure cooker from KTECH Value Series with rapid heat base and 2-year warranty.',
      seo_keywords: '3l pressure cooker value series, budget pressure cooker india, isi aluminium cooker',
      image_alt: 'KTECH Value Series 3L Everyday Pressure Cooker'
    },
    {
      id: 'prod-15',
      name: 'KTECH MasterChef Tri-Ply 24cm Deep Kadai with Stainless Lid',
      slug: 'ktech-masterchef-tri-ply-24cm-deep-kadai',
      sku: 'KT-TP-KADAI24',
      category_id: 'triply-cookware',
      subcategory_id: 'sub-triply-kadai',
      short_description: 'Professional 3-ply clad deep kadai with cast stainless steel stay-cool handles and tight-fitting lid.',
      full_description: 'Engineered for discerning cooks and commercial chefs. Whole-body 3-ply clad construction delivers ultra-fast, perfectly even heat retention for deep frying, sautéing, and simmering traditional curries without burning.',
      extMain: '.jpg',
      extraExts: ['.jpg'],
      specifications: JSON.stringify({
        'Diameter': '24 cm (2.8 Litre Capacity)',
        'Construction': 'Full Body Tri-Ply (SS 304 Inner + Aluminium Core + Magnetic SS 430 Base)',
        'Handles': 'Ergonomic Cast Stainless Steel Riveted Handles',
        'Lid': 'Heavy Stainless Steel Snug-Fit Lid',
        'Compatibility': 'Induction, Gas, Electric, Halogen, Oven Safe'
      }),
      features: JSON.stringify([
        '3-Ply Whole-Body Heat Diffusion',
        'Zero Hotspots & Low Oil Cooking',
        'Mirror Finished Non-Porous Stainless Surface',
        '10 Years Manufacturer Warranty'
      ]),
      variants: JSON.stringify(['24cm (2.8L)', '26cm (3.5L)', '28cm (4.5L)']),
      featured: 1,
      seo_title: 'KTECH MasterChef Tri-Ply 24cm Deep Kadai with Steel Lid | 10Y Warranty',
      seo_description: 'Professional 3-ply stainless steel clad 24cm deep kadai with riveted stay-cool handles, induction compatibility & 10-year warranty.',
      seo_keywords: 'tri ply deep kadai 24cm, masterchef triply kadai with lid, induction steel kadai',
      image_alt: 'KTECH MasterChef Tri-Ply 24cm Deep Kadai with Stainless Steel Lid'
    }
  ];

  const insertProduct = db.prepare(`
    INSERT INTO products (
      id, name, slug, sku, price, category_id, subcategory_id, short_description, full_description,
      image, gallery, specifications, features, variants, featured, status,
      seo_title, seo_description, seo_keywords, image_alt, canonical_url, og_title, og_description, robots_meta
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?, ?, ?, ?, ?, ?, ?, 'index, follow')
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      slug = excluded.slug,
      sku = excluded.sku,
      price = excluded.price,
      category_id = excluded.category_id,
      subcategory_id = excluded.subcategory_id,
      short_description = excluded.short_description,
      full_description = excluded.full_description,
      image = excluded.image,
      gallery = excluded.gallery,
      specifications = excluded.specifications,
      features = excluded.features,
      variants = excluded.variants,
      featured = excluded.featured,
      seo_title = excluded.seo_title,
      seo_description = excluded.seo_description,
      seo_keywords = excluded.seo_keywords,
      image_alt = excluded.image_alt
  `);

  const seededPrices = {
    'prod-01': 3890, 'prod-02': 2490, 'prod-03': 4690, 'prod-04': 3290, 'prod-05': 2750,
    'prod-06': 3450, 'prod-07': 3190, 'prod-08': 1850, 'prod-09': 4150, 'prod-10': 2890,
    'prod-11': 1690, 'prod-12': 890, 'prod-13': 790, 'prod-14': 1290, 'prod-15': 2190
  };

  rawProducts.forEach(p => {
    const catName = catNameById[p.category_id] || 'Cookware';
    const paths = buildSeededProductPaths(catName, p.name, p.extMain, p.extraExts);
    const priceVal = Number(p.price) || seededPrices[p.id] || 1990;
    insertProduct.run(
      p.id,
      p.name,
      p.slug,
      p.sku,
      priceVal,
      p.category_id,
      p.subcategory_id,
      p.short_description,
      p.full_description,
      paths.image,
      paths.gallery,
      p.specifications,
      p.features,
      p.variants,
      p.featured,
      p.seo_title,
      p.seo_description,
      p.seo_keywords,
      p.image_alt,
      `/products/${p.slug}`,
      p.seo_title,
      p.seo_description
    );
  });

  // 4. Retail Stores
  const stores = [
    {
      id: 'store-theni',
      name: 'KTECH – Theni New Home Appliances',
      slug: 'theni-new-home',
      city: 'Theni',
      address: 'No. 42, Madurai Road, Near Central Bus Stand, Theni, Tamil Nadu 625531',
      phone: '+91 77088 78603',
      email: 'theni@ktechappliances.com',
      timings: 'Mon - Sun: 9:30 AM – 9:00 PM',
      map_link: 'https://maps.google.com/?q=Theni+Tamil+Nadu',
      image: '/Images/Home/storefront-facade.png',
      is_hub: 0,
      order_num: 1
    },
    {
      id: 'store-paradise',
      name: 'KTECH – Paradise Appliances',
      slug: 'paradise-appliances',
      city: 'Coimbatore',
      address: 'Shop 18, Cross Cut Road, Gandhipuram, Coimbatore, Tamil Nadu 641012',
      phone: '+91 77088 78603',
      email: 'coimbatore@ktechappliances.com',
      timings: 'Mon - Sun: 10:00 AM – 9:30 PM',
      map_link: 'https://maps.google.com/?q=Gandhipuram+Coimbatore',
      image: '/Images/Home/storefront-facade.png',
      is_hub: 0,
      order_num: 2
    },
    {
      id: 'store-kps',
      name: 'KTECH – KPS Home Appliances',
      slug: 'kps-home-appliances',
      city: 'Madurai',
      address: '104, West Veli Street, Near Railway Junction, Madurai, Tamil Nadu 625001',
      phone: '+91 77088 78603',
      email: 'madurai@ktechappliances.com',
      timings: 'Mon - Sun: 9:30 AM – 9:00 PM',
      map_link: 'https://maps.google.com/?q=West+Veli+Street+Madurai',
      image: '/Images/Home/storefront-facade.png',
      is_hub: 0,
      order_num: 3
    },
    {
      id: 'store-coimbatore-hub',
      name: 'KTECH – Coimbatore Factory & Direct Dispatch Hub',
      slug: 'coimbatore-hub',
      city: 'Coimbatore',
      address: 'KTech Manufacturing & Central Dispatch Division, Sathy Road, Coimbatore, Tamil Nadu 641035',
      phone: '+91 77088 78603',
      email: 'sales@ktechappliances.com',
      timings: 'Mon - Sat: 9:00 AM – 7:00 PM (Direct Wholesale & Dispatch)',
      map_link: 'https://maps.google.com/?q=Sathy+Road+Coimbatore',
      image: '/Images/Home/storefront-facade.png',
      is_hub: 1,
      order_num: 4
    }
  ];

  const insertStore = db.prepare(`
    INSERT INTO stores (id, name, slug, city, address, phone, email, timings, map_link, image, is_hub, order_num)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      slug = excluded.slug,
      city = excluded.city,
      address = excluded.address,
      phone = excluded.phone,
      email = excluded.email,
      timings = excluded.timings,
      map_link = excluded.map_link,
      image = excluded.image,
      is_hub = excluded.is_hub,
      order_num = excluded.order_num
  `);
  stores.forEach(s => insertStore.run(s.id, s.name, s.slug, s.city, s.address, s.phone, s.email, s.timings, s.map_link, s.image, s.is_hub, s.order_num));

  // 5. Blogs (Using standardized /Images/Home/ paths)
  const blogs = [
    {
      id: 'blog-01',
      title: 'How to Choose the Right Pressure Cooker for Your Home',
      slug: 'how-to-choose-the-right-pressure-cooker-for-your-home',
      category: 'BUYING GUIDE',
      excerpt: 'Everything you need to know about Tri-Ply vs Hard Anodized pressure cookers, inner vs outer lids, and safety features for daily family cooking.',
      content: `<p>Pressure cookers are the daily workhorses of every Indian kitchen. Selecting the right size, lid construction, and metal metallurgy directly impacts cooking speed, nutrition retention, and long-term safety.</p>
<h3>1. Tri-Ply Stainless Steel vs Conventional Bodies</h3>
<p>KTECH Tri-Ply Stainless Steel cookware sandwiches a responsive pure aluminium heat core between a food-grade SS 304 cooking interior and a magnetic stainless steel induction base. Heat spreads evenly from the base halfway up the walls, preventing dals, curries, and biryanis from scorching at the center.</p>
<h3>2. Choosing the Ideal Family Capacity</h3>
<ul>
  <li><strong>2 to 3 Litres:</strong> Compact daily batches for 1–3 family members, tadka bases, and quick rice prep.</li>
  <li><strong>5 Litres (Most Popular):</strong> Ideal everyday choice for families of 4–6, one-pot pulao, sambar, and curries.</li>
  <li><strong>7.5+ Litres:</strong> Built for joint families, weekend entertaining, and commercial kitchen batch prep.</li>
</ul>
<h3>3. Inner Lid vs Outer Lid Construction</h3>
<p><strong>Inner lid cookers</strong> lock neatly inside the rim using steam pressure for an extra layer of mechanical security and work exceptionally well for direct separator-vessel steaming. <strong>Outer lid cookers</strong> maximize usable inner diameter, making sauteing spices and stirring thick gravies effortless before locking the lid.</p>`,
      image: '/Images/Home/blog-pressure-cooker.jpg',
      author: 'KTECH Kitchen Specialists',
      read_time: '4 min read'
    },
    {
      id: 'blog-02',
      title: 'Best Kitchenware Gift Ideas for Corporate & Bulk Gifting',
      slug: 'best-kitchenware-gift-ideas-for-corporate-and-bulk-gifting',
      category: 'GIFTING IDEAS',
      excerpt: 'Discover why high-utility kitchen appliances, Tri-ply pans, and insulated casseroles leave a permanent positive impression with employees and business partners.',
      content: `<p>Corporate milestones, festive Diwali &amp; Pongal rewards, and dealer incentive programs call for gifts that recipients genuinely value rather than tucking away in a drawer. Durable stainless steel kitchenware delivers daily brand recall inside every home.</p>
<h3>Why Families Prefer Kitchen &amp; Dining Gifts</h3>
<p>Unlike perishable sweet boxes or generic stationery, heavy-gauge cookware, thermal flasks, and insulated hotpots stay in regular family use for years—turning every meal or celebration into a positive reminder of your organization.</p>
<h3>Top-Performing Corporate Gift Tiers</h3>
<ul>
  <li><strong>Executive Budget (Under ₹1,500):</strong> Vacuum insulated SS thermal flasks, pastel insulated casseroles, or value-series cookers.</li>
  <li><strong>Mid-Tier Team Rewards (₹1,500 – ₹3,000):</strong> 3-piece PFOA-free granite cookware ensembles and 5-piece curated kitchen combo gift boxes.</li>
  <li><strong>Leadership &amp; Partner Hampers (₹3,000+):</strong> Heavy-duty 750W pure copper mixer grinders, induction + kettle bundles, or 32-piece royal stainless steel dinner sets.</li>
</ul>
<h3>Factory-Direct Customization &amp; Dispatch</h3>
<p>KTECH's Coimbatore hub supports bulk custom branding, protective festive presentation cartons, GST invoicing, and pan-India hub delivery across retail and enterprise orders.</p>`,
      image: '/Images/Home/blog-corporate-gifting.jpg',
      author: 'KTECH Corporate Gifting Division',
      read_time: '5 min read'
    },
    {
      id: 'blog-03',
      title: 'Easy Care Tips to Keep Your LPG Gas Stove Long Lasting',
      slug: 'easy-care-tips-to-keep-your-lpg-gas-stove-long-lasting',
      category: 'PRODUCT GUIDE',
      excerpt: 'Simple maintenance steps, burner cleaning methods, and glass care habits to maintain peak thermal efficiency and ensure kitchen safety.',
      content: `<p>Your toughened glass LPG cooktop runs multiple cycles every single day. With a few simple weekly habits, you can keep heavy forged brass burners delivering crisp blue flames while keeping glass surfaces spotless for years.</p>
<h3>1. Protect Toughened Glass From Thermal Shock</h3>
<p>Never wipe or splash cold water onto hot toughened glass immediately after simmering or frying. Allow the top panel to cool naturally for 10–15 minutes first, then wipe effortlessly with a damp microfiber cloth and mild dish soap.</p>
<h3>2. Keep Brass Burner Ports Unclogged</h3>
<ul>
  <li>Soak removable forged brass burners once a month in warm soapy water with a spoon of vinegar or baking soda.</li>
  <li>Gently brush off carbon buildup using a soft brass/nylon brush—avoid metal pins that widen precision gas jets.</li>
  <li>Dry burners completely before seating them back to guarantee a clean blue flame that saves up to 15% LPG fuel.</li>
</ul>
<h3>3. Inspect Hobs, Knobs &amp; Spill Trays</h3>
<p>Empty stainless steel spill trays daily so boil-overs don't bake onto burner gaskets, and wipe ergonomically sealed control knobs with a dry cloth so rotation remains smooth and firm.</p>`,
      image: '/Images/Home/blog-lpg-gas-stove.jpg',
      author: 'KTECH Technical Service Team',
      read_time: '3 min read'
    }
  ];

  const insertBlog = db.prepare(`
    INSERT INTO blogs (id, title, slug, category, excerpt, content, image, author, read_time, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'published')
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      slug = excluded.slug,
      category = excluded.category,
      excerpt = excluded.excerpt,
      content = excluded.content,
      image = excluded.image,
      author = excluded.author,
      read_time = excluded.read_time
  `);
  blogs.forEach(b => insertBlog.run(b.id, b.title, b.slug, b.category, b.excerpt, b.content, b.image, b.author, b.read_time));

  // 6. Default Site Pages SEO Metadata
  const pagesSeo = [
    {
      page_key: 'home',
      page_name: 'Homepage',
      path: '/',
      seo_title: 'KTECH Home Appliances | Quality Kitchenware, Cookware & Bulk Gifting',
      seo_description: 'Explore KTECH Home Appliances: Tri-Ply cookware, non-stick sets, LPG gas stoves, mixer grinders & wholesale corporate gifting across India.',
      seo_keywords: 'ktech home appliances, kitchenware coimbatore, pressure cookers, mixer grinders, corporate gifting kitchenware',
      og_title: 'KTECH Home Appliances | Quality Kitchen Solutions for Everyday Living',
      og_description: 'Trusted kitchenware & home appliances for modern homes, retailers & B2B corporate gifting.',
      og_image: '/Images/Home/hero-showcase.png',
      canonical_url: '/',
      robots_meta: 'index, follow'
    },
    {
      page_key: 'categories',
      page_name: 'Categories Directory',
      path: '/categories',
      seo_title: 'Product Categories | 12 Kitchenware & Appliance Lines - KTECH',
      seo_description: 'Browse KTECH 12 product categories: Cookware, Non-Stick, Tri-Ply, LPG Gas Stoves, Mixer Grinders, Electronic Appliances, Dinner Sets & Gift Packs.',
      seo_keywords: 'ktech categories, kitchen appliance categories, cookware collections',
      og_title: 'Browse KTECH Product Categories',
      og_description: 'Complete retail and wholesale range across 12 specialized kitchenware categories.',
      og_image: '/Images/categories/Cookware.png',
      canonical_url: '/categories',
      robots_meta: 'index, follow'
    },
    {
      page_key: 'products',
      page_name: 'All Products Catalogue',
      path: '/products',
      seo_title: 'All Products Catalogue | Cookware & Home Appliances - KTECH',
      seo_description: 'Search and filter KTECH full catalogue of copper-motor mixer grinders, Tri-Ply cookware, toughened glass gas stoves, dinner sets & gift combos.',
      seo_keywords: 'ktech product catalogue, mixer grinder price quote, triply cookware india',
      og_title: 'KTECH Product Catalogue',
      og_description: 'Explore technical specifications and request direct factory quotations.',
      og_image: '/Images/Home/products-hero-showcase.png',
      canonical_url: '/products',
      robots_meta: 'index, follow'
    },
    {
      page_key: 'about',
      page_name: 'About KTECH',
      path: '/about-us',
      seo_title: 'About KTECH Home Appliances | 21+ Years of Kitchen Excellence',
      seo_description: 'Learn about KTECH Home Appliances: 21+ years crafting ISI-certified kitchenware, copper-motor appliances, and B2B retail & corporate partnerships.',
      seo_keywords: 'about ktech, coimbatore home appliances manufacturer, ktech heritage',
      og_title: 'About KTECH Home Appliances',
      og_description: 'Quality Products. Trusted Partnerships across South India and nationwide.',
      og_image: '/Images/Home/about-emblem.png',
      canonical_url: '/about-us',
      robots_meta: 'index, follow'
    },
    {
      page_key: 'bulk',
      page_name: 'Bulk & Gifting Solutions',
      path: '/bulk-solutions',
      seo_title: 'Bulk Supply & Corporate Gifting Solutions | Factory Direct - KTECH',
      seo_description: 'Wholesale dealer supply, custom-branded Diwali & Pongal festival hampers, and wedding return gifts direct from KTECH Coimbatore hub.',
      seo_keywords: 'bulk cookware supply, corporate gifting coimbatore, festival gift packs wholesale',
      og_title: 'KTECH Bulk & Corporate Gifting Solutions',
      og_description: 'Factory-direct pricing with custom branding and pan-India dispatch.',
      og_image: '/Images/Home/bulk-corporate-gifting.jpg',
      canonical_url: '/bulk-solutions',
      robots_meta: 'index, follow'
    },
    {
      page_key: 'stores',
      page_name: 'Our Retail Stores',
      path: '/our-stores',
      seo_title: 'KTECH Retail Stores & Coimbatore Dispatch Hub | Store Locator',
      seo_description: 'Visit KTECH retail showrooms in Theni, Coimbatore, Madurai, and our factory wholesale dispatch hub across Tamil Nadu.',
      seo_keywords: 'ktech showroom coimbatore, ktech theni store, ktech madurai appliances',
      og_title: 'Visit KTECH Retail Stores',
      og_description: 'Explore our showrooms and central factory dispatch hub in South India.',
      og_image: '/Images/Home/storefront-facade.png',
      canonical_url: '/our-stores',
      robots_meta: 'index, follow'
    },
    {
      page_key: 'blogs',
      page_name: 'Blogs & Guides',
      path: '/blogs',
      seo_title: 'Kitchen Buying Guides, Care Tips & Gifting Ideas - KTECH Blog',
      seo_description: 'Expert buying guides on choosing pressure cookers, gas stove maintenance tips, and corporate gifting strategies from KTECH.',
      seo_keywords: 'pressure cooker buying guide, lpg stove care tips, corporate kitchen gifts blog',
      og_title: 'KTECH Kitchen Blogs & Insights',
      og_description: 'Practical cookware guides and home appliance care articles.',
      og_image: '/Images/Home/blog-pressure-cooker.jpg',
      canonical_url: '/blogs',
      robots_meta: 'index, follow'
    },
    {
      page_key: 'contact',
      page_name: 'Contact Us',
      path: '/contact',
      seo_title: 'Contact KTECH Home Appliances | Wholesale Desk & Showroom Support',
      seo_description: 'Connect with KTECH sales and B2B wholesale desk in Coimbatore. Call +91 77088 78603 or request an instant quotation online.',
      seo_keywords: 'contact ktech, ktech phone number, wholesale cookware enquiry coimbatore',
      og_title: 'Contact KTECH Home Appliances',
      og_description: 'Get direct sales assistance for retail, dealer, and bulk enquiries.',
      og_image: '/Images/Home/storefront-facade.png',
      canonical_url: '/contact',
      robots_meta: 'index, follow'
    }
  ];

  const insertPageSeo = db.prepare(`
    INSERT INTO page_seo (page_key, page_name, path, seo_title, seo_description, seo_keywords, og_title, og_description, og_image, canonical_url, robots_meta)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(page_key) DO NOTHING
  `);
  pagesSeo.forEach(p =>
    insertPageSeo.run(
      p.page_key, p.page_name, p.path, p.seo_title, p.seo_description,
      p.seo_keywords, p.og_title, p.og_description, p.og_image, p.canonical_url, p.robots_meta
    )
  );

  console.log('Database seeded successfully!');
  console.log(`- Categories:    ${categories.length}`);
  console.log(`- Subcategories: ${subcategories.length}`);
  console.log(`- Products:      ${rawProducts.length}`);
  console.log(`- Stores:        ${stores.length}`);
  console.log(`- Blogs:         ${blogs.length}`);
  console.log(`- SEO Pages:     ${pagesSeo.length}`);
}

if (require.main === module) {
  seedDatabase();
}

module.exports = seedDatabase;
