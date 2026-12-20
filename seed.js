/**
 * KTECH Home Appliances - Database Seed Script
 * Populates all 10 official categories, products (zero subcategories, zero SKU exposure,
 * category/product canonical URLs & price-aware product variants), stores, blogs, and SEO pages.
 * Works identically on both Turso HTTP v2 Cloud and local SQLite.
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

async function seedDatabase() {
  console.log(`Seeding KTECH database (${db.mode}) with 10 categories, products, stores, blogs & SEO...`);

  await db.ensureSchema();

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

  const settingStmts = settings.map(([k, v]) => ({
    sql: `
      INSERT INTO settings (key, value, updated_at)
      VALUES (?, ?, datetime('now'))
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
    `,
    params: [k, v]
  }));

  // Clean existing catalogue tables cleanly while preserving enquiries, quotes, and admin users
  await db.execBatch([
    { sql: 'DELETE FROM products' },
    { sql: 'DELETE FROM subcategories' },
    { sql: 'DELETE FROM categories' },
    ...settingStmts
  ]);

  // 2. The 10 Official Categories
  const categories = [
    {
      id: 'cookware',
      name: 'Cookware',
      slug: 'cookware',
      description: 'Heavy-gauge food-grade stainless steel pots, pressure cookers, granite non-stick pans, and everyday cooking vessels.',
      image: '/Images/categories/Cookware.png',
      featured: 1,
      order_num: 1,
      seo_title: 'Stainless Steel Cookware & Pressure Cookers | Wholesale & Retail - KTECH',
      seo_description: 'Shop KTECH heavy-gauge stainless steel cookware, pressure cookers, non-stick sets, deep kadais, and saucepans for daily Indian cooking and bulk B2B supply.',
      seo_keywords: 'stainless steel cookware, ktech cookware, pressure cookers, ss 304 cooking pots, wholesale cookware india'
    },
    {
      id: 'triply-cookware',
      name: 'Tri-Ply Cookware',
      slug: 'tri-ply-cookware',
      description: '3-layer bonded technology with SS 304 interior, aluminium heat core, and magnetic induction base for uniform, hotspot-free cooking.',
      image: '/Images/categories/Tri-Ply_Cookware.jpg',
      featured: 1,
      order_num: 2,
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
      order_num: 3,
      seo_title: 'Toughened Glass LPG Gas Stoves (2, 3 & 4 Burner) - KTECH',
      seo_description: 'ISI-certified toughened glass LPG gas stoves featuring heavy forged brass burners, spill-proof drip trays, and direct factory bulk pricing.',
      seo_keywords: 'lpg gas stove, 3 burner glass gas stove, brass burner cooktop, ktech gas stove'
    },
    {
      id: 'electrical-appliances',
      name: 'Electrical Appliances',
      slug: 'electrical-appliances',
      description: 'Heavy-duty pure copper motor mixer grinders, 2000W preset induction cooktops, rapid-boil electric kettles, and daily kitchen electricals.',
      image: '/Images/categories/Electronic_Appliances.jpg',
      featured: 1,
      order_num: 4,
      seo_title: 'Electrical Kitchen Appliances | Mixer Grinders, Induction & Kettles - KTECH',
      seo_description: 'Explore KTECH electrical kitchen appliances including 750W copper-motor mixer grinders, 2000W induction cooktops, and cordless stainless steel electric kettles.',
      seo_keywords: 'electrical kitchen appliances, 750w mixer grinder, induction cooktop, stainless steel electric kettle'
    },
    {
      id: 'dinner-sets',
      name: 'Dinner Sets',
      slug: 'dinner-sets',
      description: 'Mirror-finish stainless steel family dinner services, royal thali sets, serving bowls, and dining accessories.',
      image: '/Images/categories/Dinner_Sets.png',
      featured: 1,
      order_num: 5,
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
      order_num: 6,
      seo_title: 'Vacuum Flasks, Steel Water Bottles & Tumblers - KTECH Drinkware',
      seo_description: 'BPA-free SS 304 vacuum insulated flasks (24h retention), water bottles, and heavy-gauge steel tumbler sets for retail and corporate gifting.',
      seo_keywords: 'vacuum thermal flask, stainless steel water bottle, steel tumbler set, ktech drinkware'
    },
    {
      id: 'insulated-hot-boxes',
      name: 'Insulated Hot Boxes',
      slug: 'insulated-hot-boxes',
      description: 'Double-walled PUF insulated hotpot casseroles and stainless steel food warmers engineered to retain freshness and heat for hours.',
      image: '/Images/categories/Dining_Serving.jpg',
      featured: 1,
      order_num: 7,
      seo_title: 'Insulated Hot Boxes & Stainless Steel Casseroles - KTECH',
      seo_description: 'Double-wall PUF insulated stainless steel hot boxes and twist-lock casseroles crafted to keep rotis, biryanis & curries steaming hot for 6+ hours.',
      seo_keywords: 'insulated hot boxes, stainless steel casserole, hotbox food warmer, ktech casserole'
    },
    {
      id: 'insulated-lunch-boxes',
      name: 'Insulated Lunch Boxes',
      slug: 'insulated-lunch-boxes',
      description: 'Leakproof stainless steel insulated office tiffins, multi-tier school lunch carriers, and thermal meal boxes with carry bags.',
      image: '/Images/categories/Insulated_Lunch_Boxes.jpg',
      featured: 1,
      order_num: 8,
      seo_title: 'Insulated Stainless Steel Lunch Boxes & Office Tiffin Carriers - KTECH',
      seo_description: 'Spill-proof 2-tier, 3-tier, and 4-tier vacuum and PUF insulated stainless steel lunch boxes designed for office, school & travel meals.',
      seo_keywords: 'insulated lunch box, stainless steel tiffin box, 3 tier lunch carrier, leakproof steel tiffin'
    },
    {
      id: 'storage-containers',
      name: 'Storage Containers',
      slug: 'storage-containers',
      description: 'Airtight food-grade stainless steel kitchen canisters, see-through pantry jars, masala boxes, and dry-food storage sets.',
      image: '/Images/categories/Storage_Containers.jpg',
      featured: 1,
      order_num: 9,
      seo_title: 'Airtight Stainless Steel Storage Containers & Pantry Canisters - KTECH',
      seo_description: 'Hygienic food-grade SS 304 airtight storage containers and moisture-seal pantry canisters built for Indian grains, pulses, coffee & snacks.',
      seo_keywords: 'stainless steel storage containers, airtight kitchen canisters, pantry steel jars india'
    },
    {
      id: 'stainless-steel-combo-sets',
      name: 'Stainless Steel Combo Sets',
      slug: 'stainless-steel-combo-sets',
      description: 'Factory-direct curated stainless steel cookware combos, festive celebration bundles, and custom-branded corporate & wedding gift sets.',
      image: '/Images/categories/Combo_Gift_Sets.jpg',
      featured: 1,
      order_num: 10,
      seo_title: 'Stainless Steel Combo Sets & Corporate Gift Packs - KTECH',
      seo_description: 'Curated multi-piece stainless steel cookware combo sets and corporate festive hampers packed in presentation boxes for retail and bulk B2B supply.',
      seo_keywords: 'stainless steel combo sets, kitchen combo gift set, corporate gifting kitchenware, wedding return gift cookware'
    }
  ];

  await db.execBatch(categories.map(c => ({
    sql: `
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
    `,
    params: [c.id, c.name, c.slug, c.description, c.image, c.featured, c.order_num, c.seo_title, c.seo_description, c.seo_keywords]
  })));

  const catNameById = Object.fromEntries(categories.map(c => [c.id, c.name]));
  const catSlugById = Object.fromEntries(categories.map(c => [c.id, c.slug]));

  // 3. Products directly under Categories (no subcategories, no SKU exposure, price-aware variants)
  const rawProducts = [
    {
      id: 'prod-01',
      name: 'KTECH 750W Heavy Duty Mixer Grinder with 3 SS Jars',
      slug: 'ktech-750w-heavy-duty-mixer-grinder',
      price: 3890,
      category_id: 'electrical-appliances',
      imageFolderCategory: 'Mixer & Grinders',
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
      variants: JSON.stringify([
        { label: 'Teal & White (750W)', price: 3890, default: true },
        { label: 'Gloss Black (750W)', price: 3990 },
        { label: 'Silver Grey (1000W Pro)', price: 4490 }
      ]),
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
      price: 2490,
      category_id: 'cookware',
      imageFolderCategory: 'Non-Stick Cookware',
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
      variants: JSON.stringify([
        { label: 'Granite Teal (3-Piece)', price: 2490, default: true },
        { label: 'Granite Red (3-Piece)', price: 2490 },
        { label: 'Granite Grey (5-Piece Pro)', price: 3390 }
      ]),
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
      price: 4690,
      category_id: 'gas-stoves',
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
      variants: JSON.stringify([
        { label: '2-Burner Glass Top', price: 3490 },
        { label: '3-Burner Glass Top', price: 4690, default: true },
        { label: '4-Burner Glass Top', price: 5890 }
      ]),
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
      price: 3290,
      category_id: 'dinner-sets',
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
      variants: JSON.stringify([
        { label: '24-Piece Set', price: 2490 },
        { label: '32-Piece Set', price: 3290, default: true },
        { label: '51-Piece Grand Set', price: 4890 }
      ]),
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
      price: 2750,
      category_id: 'stainless-steel-combo-sets',
      imageFolderCategory: 'Combo Gift Sets',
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
      variants: JSON.stringify([
        { label: 'Standard 5-Piece', price: 2750, default: true },
        { label: 'Deluxe 7-Piece', price: 3690 }
      ]),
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
      price: 3450,
      category_id: 'electrical-appliances',
      imageFolderCategory: 'Electronic Appliances',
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
      variants: JSON.stringify([
        { label: 'Induction + Kettle Set', price: 3450, default: true },
        { label: '2000W Induction Solo', price: 2290 },
        { label: '1.8L Electric Kettle Solo', price: 1290 }
      ]),
      featured: 1,
      seo_title: 'KTECH 2000W Preset Induction Cooktop & 1.8L Electric Kettle',
      seo_description: 'Save gas with KTECH 2000W Indian preset induction cooktop and 1.8L SS 304 rapid-boil cordless electric kettle.',
      seo_keywords: '2000w induction cooktop, 1.8l electric kettle, ktech electronic kitchen appliances',
      image_alt: 'KTECH 2000W Induction Cooktop and 1.8L Electric Kettle'
    },
    {
      id: 'prod-07',
      name: 'KTECH Tri-Ply Stainless Steel Pressure Cooker (Inner Lid)',
      imageFolderName: 'KTECH 5L Tri-Ply Stainless Steel Pressure Cooker (Inner Lid)',
      slug: 'ktech-5l-tri-ply-stainless-steel-pressure-cooker',
      price: 3190,
      category_id: 'triply-cookware',
      short_description: '3-layer clad stainless steel and aluminium core pressure cooker available in 3L, 5L, 6L, and 7.5L capacities.',
      full_description: 'Crafted with a sandwich of SS 304 interior, aluminium core, and magnetic SS 430 exterior base. Eliminates hot spots, retains vitamins, and handles pressure with a precision weight valve and gasket release system.',
      extMain: '.jpg',
      extraExts: ['.jpg'],
      specifications: JSON.stringify({
        'Capacity Options': '3 Litre / 5 Litre / 6 Litre / 7.5 Litre',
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
      variants: JSON.stringify([
        { label: '3 Litre', price: 2490 },
        { label: '5 Litre', price: 3190, default: true },
        { label: '6 Litre', price: 3590 },
        { label: '7.5 Litre', price: 4190 }
      ]),
      featured: 1,
      seo_title: 'KTECH Tri-Ply Stainless Steel Pressure Cooker (3L, 5L, 6L, 7.5L)',
      seo_description: 'Shop KTECH Tri-Ply SS 304 inner-lid pressure cooker in 3L, 5L, 6L & 7.5L sizes with aluminium core for uniform heating and 5-year warranty.',
      seo_keywords: 'tri ply pressure cooker, stainless steel inner lid cooker, 3l 5l 6l pressure cooker',
      image_alt: 'KTECH Tri-Ply Stainless Steel Inner Lid Pressure Cooker'
    },
    {
      id: 'prod-08',
      name: 'KTECH Executive Corporate & Festive Gifting Hamper',
      slug: 'ktech-executive-corporate-festive-gifting-hamper',
      price: 1850,
      category_id: 'stainless-steel-combo-sets',
      imageFolderCategory: 'Festival Gift Packs',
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
      variants: JSON.stringify([
        { label: 'Silver Tier Hamper', price: 1450 },
        { label: 'Gold Tier Hamper', price: 1850, default: true },
        { label: 'Platinum Custom Pack', price: 2650 }
      ]),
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
      price: 4150,
      category_id: 'stainless-steel-combo-sets',
      imageFolderCategory: 'Festival Gift Packs',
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
      variants: JSON.stringify([
        { label: 'Festival Standard', price: 4150, default: true },
        { label: 'Festival Premium', price: 4950 }
      ]),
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
      price: 2890,
      category_id: 'cookware',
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
      variants: JSON.stringify([
        { label: '3-Piece Ensemble', price: 2890, default: true },
        { label: '5-Piece Family Set', price: 4290 }
      ]),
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
      price: 1690,
      category_id: 'insulated-hot-boxes',
      imageFolderCategory: 'Dining & Serving',
      short_description: 'Double-wall PUF insulated food warmer casserole with twist-lock lid keeps rotis, rice, and curries hot for 6+ hours.',
      full_description: 'Designed for gracious everyday serving and family feasts. High-grade mirror-polished stainless steel interior is completely non-reactive and odorless, while the stylish ribbed exterior brings elegance to any dining table.',
      extMain: '.jpg',
      extraExts: ['.jpg'],
      specifications: JSON.stringify({
        'Capacity': '1500 ml / 2500 ml / Twin Pack',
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
      variants: JSON.stringify([
        { label: 'Pastel Teal 1500ml', price: 1190 },
        { label: 'Pastel Teal 2500ml', price: 1690, default: true },
        { label: 'Twin Pack (1500 + 2500ml)', price: 2690 }
      ]),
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
      price: 890,
      category_id: 'drinkware',
      short_description: 'Double-wall copper coated vacuum flask keeping beverages steaming hot or ice cold for 24 hours.',
      full_description: 'Crafted from 18/8 food-grade SS 304 with advanced copper-plated vacuum technology. Sweat-proof, condensation-free, and leak-proof design perfect for travel, office, bedside, and gym.',
      extMain: '.jpg',
      extraExts: ['.jpg'],
      specifications: JSON.stringify({
        'Capacity': '750 ml / 1000 ml (1 Litre)',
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
      variants: JSON.stringify([
        { label: '750ml Compact Steel', price: 690 },
        { label: 'Metallic Silver 1L', price: 890, default: true },
        { label: 'Matte Black 1L', price: 950 }
      ]),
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
      price: 790,
      category_id: 'drinkware',
      short_description: 'Classic South Indian mirror-polished dining tumblers in heavy food-grade stainless steel.',
      full_description: 'Traditional yet timeless, these heavy gauge stainless steel drinking glasses are ideal for everyday water, lassi, buttermilk, and filter coffee. Features rolled edges for mouth comfort and unbreakable durability.',
      extMain: '.jpg',
      extraExts: [],
      specifications: JSON.stringify({
        'Quantity': '6-Piece / 12-Piece Family Pack',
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
      variants: JSON.stringify([
        { label: '6-Piece Set (350ml)', price: 790, default: true },
        { label: '12-Piece Family Pack', price: 1490 }
      ]),
      featured: 1,
      seo_title: 'KTECH 6-Piece Heavy Gauge Stainless Steel Tumbler Set (350ml)',
      seo_description: 'Unbreakable mirror-polished 350ml heavy-gauge stainless steel tumbler glasses for home dining, water, lassi & filter coffee.',
      seo_keywords: 'stainless steel tumbler set, steel water glasses 6 pieces, heavy gauge steel tumbler',
      image_alt: 'KTECH 6-Piece Heavy Gauge Stainless Steel Tumbler Set'
    },
    {
      id: 'prod-14',
      name: 'KTECH Value Series Everyday Pressure Cooker',
      imageFolderName: 'KTECH Value Series 3L Everyday Pressure Cooker',
      slug: 'ktech-value-series-3l-everyday-pressure-cooker',
      price: 1290,
      category_id: 'cookware',
      imageFolderCategory: 'Value Series',
      short_description: 'High-utility, budget-friendly ISI-certified pressure cooker available in 3 Litre, 5 Litre, and 6 Litre capacities.',
      full_description: 'The KTECH Value Series delivers proven durability at an economical price point. Made with virgin grade aluminium alloy, precision vent weight, and durable heat-resistant bakelite handles for dependable everyday performance.',
      extMain: '.jpg',
      extraExts: [],
      specifications: JSON.stringify({
        'Capacity Options': '3 Litre / 5 Litre / 6 Litre',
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
      variants: JSON.stringify([
        { label: '3 Litre Outer Lid', price: 1290, default: true },
        { label: '5 Litre Outer Lid', price: 1690 },
        { label: '6 Litre Outer Lid', price: 1950 }
      ]),
      featured: 1,
      seo_title: 'KTECH Value Series Everyday Pressure Cooker (3L, 5L, 6L)',
      seo_description: 'Affordable ISI-certified virgin aluminium pressure cooker in 3L, 5L & 6L sizes from KTECH Value Series with rapid heat base.',
      seo_keywords: 'pressure cooker value series, 3l 5l 6l pressure cooker india, isi aluminium cooker',
      image_alt: 'KTECH Value Series Everyday Pressure Cooker'
    },
    {
      id: 'prod-15',
      name: 'KTECH MasterChef Tri-Ply 24cm Deep Kadai with Stainless Lid',
      slug: 'ktech-masterchef-tri-ply-24cm-deep-kadai',
      price: 2190,
      category_id: 'triply-cookware',
      short_description: 'Professional 3-ply clad deep kadai with cast stainless steel stay-cool handles and tight-fitting lid.',
      full_description: 'Engineered for discerning cooks and commercial chefs. Whole-body 3-ply clad construction delivers ultra-fast, perfectly even heat retention for deep frying, sautéing, and simmering traditional curries without burning.',
      extMain: '.jpg',
      extraExts: ['.jpg'],
      specifications: JSON.stringify({
        'Diameter Options': '24cm (2.8L) / 26cm (3.5L) / 28cm (4.5L)',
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
      variants: JSON.stringify([
        { label: '24cm (2.8L)', price: 2190, default: true },
        { label: '26cm (3.5L)', price: 2490 },
        { label: '28cm (4.5L)', price: 2890 }
      ]),
      featured: 1,
      seo_title: 'KTECH MasterChef Tri-Ply Deep Kadai with Steel Lid | 10Y Warranty',
      seo_description: 'Professional 3-ply stainless steel clad deep kadai in 24cm, 26cm & 28cm sizes with riveted stay-cool handles & 10-year warranty.',
      seo_keywords: 'tri ply deep kadai 24cm, masterchef triply kadai with lid, induction steel kadai',
      image_alt: 'KTECH MasterChef Tri-Ply 24cm Deep Kadai with Stainless Steel Lid'
    },
    {
      id: 'prod-16',
      name: 'KTECH 3-Piece Airtight Stainless Steel Storage Container Set',
      slug: 'ktech-3-piece-airtight-storage-container-set',
      price: 1190,
      category_id: 'storage-containers',
      short_description: 'Food-grade SS 304 airtight pantry canisters with see-through locking lids to keep staples fresh and crisp.',
      full_description: 'Built for clean, organized Indian kitchens. Crafted from hygienic 100% rust-proof stainless steel with BPA-free silicone seal lids and durable snap clasps that lock out moisture, humidity, and pantry pests.',
      extMain: '.jpg',
      extraExts: [],
      specifications: JSON.stringify({
        'Set Capacities': '750 ml + 1200 ml + 1750 ml (3-Piece Set)',
        'Material': 'Food Grade 18/8 Stainless Steel (SS 304)',
        'Seal Mechanism': 'Airtight Silicone Gasket with Clasp Lock',
        'Lid Style': 'Clear-View Tempered Top Ring',
        'Cleaning': 'Wide-Mouth Easy Wash & Stain Resistant'
      }),
      features: JSON.stringify([
        'Airtight Moisture-Lock Freshness Seal',
        'Rust-Proof Food Grade Steel Body',
        'See-Through Lid for Instant Pantry Identification',
        'Ideal for Grains, Pulses, Pasta, Tea & Coffee'
      ]),
      variants: JSON.stringify([
        { label: '3-Piece Canister Set', price: 1190, default: true },
        { label: '6-Piece Pantry Pack', price: 2190 }
      ]),
      featured: 1,
      seo_title: 'KTECH 3-Piece Airtight Stainless Steel Storage Container Set',
      seo_description: 'Hygienic SS 304 airtight stainless steel storage containers with see-through silicone lock lids for keeping staples, snacks & coffee fresh.',
      seo_keywords: 'stainless steel storage containers, airtight kitchen canisters, pantry steel container set',
      image_alt: 'KTECH 3-Piece Airtight Stainless Steel Storage Container Set'
    },
    {
      id: 'prod-17',
      name: 'KTECH 3-Tier Stainless Steel Insulated Lunch Box Carrier',
      slug: 'ktech-3-tier-insulated-lunch-box-carrier',
      price: 990,
      category_id: 'insulated-lunch-boxes',
      short_description: 'Leakproof multi-tier brushed stainless steel insulated tiffin carrier with teal grip handle and locking side clips.',
      full_description: 'Keep home-cooked lunches warm, hygienic, and completely spill-free from morning till mealtime. Crafted from heavy-gauge SS 304 interiors with snug gasket-sealed compartments and heavy-duty side lock clasps.',
      extMain: '.jpg',
      extraExts: [],
      specifications: JSON.stringify({
        'Configuration': '2-Tier / 3-Tier / 4-Tier Options',
        'Capacity': '3 x 450 ml Compartments (1350 ml Total)',
        'Material': 'Food Grade SS 304 Interior & Brushed Exterior',
        'Seal Type': 'Silicone Leakproof Ring with Twin Side Clips',
        'Handle': 'Ergonomic Cool-Grip Carrying Top Handle'
      }),
      features: JSON.stringify([
        'Spill-Proof & Odor-Free Stainless Interiors',
        'Long-Lasting Meal Warmth Retention',
        'Heavy-Duty Stainless Side Locking Clasps',
        'Compact & Travel-Ready for Office or School'
      ]),
      variants: JSON.stringify([
        { label: '2-Tier Office Tiffin', price: 790 },
        { label: '3-Tier Family Tiffin', price: 990, default: true },
        { label: '4-Tier Jumbo Carrier', price: 1250 }
      ]),
      featured: 1,
      seo_title: 'KTECH 3-Tier Stainless Steel Insulated Lunch Box Carrier',
      seo_description: 'Leakproof 2-tier, 3-tier & 4-tier brushed stainless steel insulated tiffin lunch box with side lock clasps and carry handle.',
      seo_keywords: 'insulated lunch box steel, 3 tier stainless steel tiffin, office lunch carrier india',
      image_alt: 'KTECH 3-Tier Stainless Steel Insulated Lunch Box Carrier'
    }
  ];

  const productStmts = rawProducts.map(p => {
    const catName = catNameById[p.category_id] || 'Cookware';
    const catSlug = catSlugById[p.category_id] || p.category_id;
    const paths = buildSeededProductPaths(p.imageFolderCategory || catName, p.imageFolderName || p.name, p.extMain, p.extraExts);
    const canonicalPath = `/${catSlug}/${p.slug}`;
    return {
      sql: `
        INSERT INTO products (
          id, name, slug, sku, price, category_id, subcategory_id, short_description, full_description,
          image, gallery, specifications, features, variants, featured, status,
          seo_title, seo_description, seo_keywords, image_alt, canonical_url, og_title, og_description, robots_meta
        )
        VALUES (?, ?, ?, NULL, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?, ?, ?, ?, ?, ?, ?, 'index, follow')
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          slug = excluded.slug,
          sku = NULL,
          price = excluded.price,
          category_id = excluded.category_id,
          subcategory_id = NULL,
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
          image_alt = excluded.image_alt,
          canonical_url = excluded.canonical_url
      `,
      params: [
        p.id, p.name, p.slug, p.price, p.category_id,
        p.short_description, p.full_description, paths.image, paths.gallery,
        p.specifications, p.features, p.variants, p.featured,
        p.seo_title, p.seo_description, p.seo_keywords, p.image_alt,
        canonicalPath, p.seo_title, p.seo_description
      ]
    };
  });
  await db.execBatch(productStmts);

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

  await db.execBatch(stores.map(s => ({
    sql: `
      INSERT INTO stores (id, name, slug, city, address, phone, email, timings, map_link, image, is_hub, order_num)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name, slug = excluded.slug, city = excluded.city,
        address = excluded.address, phone = excluded.phone, email = excluded.email,
        timings = excluded.timings, map_link = excluded.map_link, image = excluded.image,
        is_hub = excluded.is_hub, order_num = excluded.order_num
    `,
    params: [s.id, s.name, s.slug, s.city, s.address, s.phone, s.email, s.timings, s.map_link, s.image, s.is_hub, s.order_num]
  })));

  // 5. Blogs (Strict 6 Ordered KTECH Blog Categories)
  const blogs = [
    {
      id: 'blog-01',
      title: 'How to Choose the Right Pressure Cooker for Your Home',
      slug: 'how-to-choose-the-right-pressure-cooker-for-your-home',
      category: 'Guides & Tips',
      excerpt: 'Everything you need to know about Tri-Ply vs Hard Anodized pressure cookers, inner vs outer lids, and safety features for daily family cooking.',
      content: `<p>Pressure cookers are the daily workhorses of every Indian kitchen. Selecting the right size, lid construction, and metal metallurgy directly impacts cooking speed, nutrition retention, and long-term safety.</p><h2>1. Tri-Ply Stainless Steel vs Conventional Bodies</h2><p>KTECH Tri-Ply Stainless Steel cookware sandwiches a responsive pure aluminium heat core between a food-grade SS 304 cooking interior and a magnetic stainless steel induction base. Heat spreads evenly from the base halfway up the walls, preventing dals, curries, and biryanis from scorching at the center.</p><h2>2. Choosing the Ideal Family Capacity</h2><ul><li><strong>2 to 3 Litres:</strong> Compact daily batches for 1–3 family members, tadka bases, and quick rice prep.</li><li><strong>5 to 6 Litres (Most Popular):</strong> Ideal everyday choice for families of 4–6, one-pot pulao, sambar, and curries.</li><li><strong>7.5+ Litres:</strong> Built for joint families, weekend entertaining, and commercial kitchen batch prep.</li></ul><h2>3. Inner Lid vs Outer Lid Construction</h2><p><strong>Inner lid cookers</strong> lock neatly inside the rim using steam pressure for an extra layer of mechanical security and work exceptionally well for direct separator-vessel steaming. <strong>Outer lid cookers</strong> maximize usable inner diameter, making sauteing spices and stirring thick gravies effortless before locking the lid.</p>`,
      image: '/Images/Home/blog-pressure-cooker.jpg',
      banner_image: '/Images/Tri-Ply Cookware/KTECH 5L Tri-Ply Stainless Steel Pressure Cooker (Inner Lid)/KTECH_5L_Tri_Ply_Stainless_Steel_Pressure_Cooker_Inner_Lid.jpg',
      author: 'KTECH Kitchen Specialists',
      read_time: '4 min read',
      featured: 1,
      faqs: JSON.stringify([
        { q: 'Does Tri-Ply stainless steel work on induction cooktops?', a: 'Yes, KTECH Tri-Ply pressure cookers come with magnetic SS 430 exterior layers compatible with LPG gas and induction stovetops.' }
      ])
    },
    {
      id: 'blog-02',
      title: 'Top Corporate Gift Ideas for Employees, Clients and Business Partners',
      slug: 'best-kitchenware-gift-ideas-for-corporate-and-bulk-gifting',
      category: 'Corporate Gifting',
      excerpt: 'Discover useful kitchen and home appliances that make employee appreciation and client gifting far more meaningful.',
      content: `<p>Corporate gifting is a meaningful way to appreciate employees, customers and business partners. Choosing useful products helps your gifts become part of recipients' everyday life while reflecting your organization's values.</p><h2>Why Corporate Gifting Matters</h2><p>Thoughtful gifts strengthen long-term relationships and express sincere appreciation during onboarding, milestones, and annual reviews.</p><h3>Best Corporate Gift Ideas</h3><ul><li><strong>Insulated Hot Boxes &amp; Lunch Carriers:</strong> Built for office commuters and hybrid teams.</li><li><strong>Vacuum Insulated Flasks:</strong> Sleek stainless steel tumblers &amp; bottles with laser logo etching.</li><li><strong>5-Piece Kitchen Combo Gift Boxes:</strong> Curated everyday cooking vessels packed in custom presentation boxes.</li></ul><table><thead><tr><th>Gift Category</th><th>Suitable For</th></tr></thead><tbody><tr><td>Insulated Hot Boxes &amp; Lunch Boxes</td><td>Employee appreciation &amp; onboarding</td></tr><tr><td>Stainless Steel Combo Sets</td><td>Client &amp; leadership gifts</td></tr><tr><td>Dinner Sets &amp; Drinkware</td><td>Festive &amp; annual rewards</td></tr><tr><td>Electrical Appliances</td><td>Partner recognition milestones</td></tr></tbody></table><h2>How to Choose the Right Gifts</h2><p>Set a clear per-person budget, confirm required quantities, and shortlist SKUs with GST ITC invoicing and multi-city fulfillment support.</p>`,
      image: '/Images/Home/blog-corporate-gifting.jpg',
      banner_image: '/Images/Home/blog-corporate-gifting.jpg',
      author: 'KTECH Editorial Team',
      read_time: '5 min read',
      featured: 1,
      faqs: JSON.stringify([
        { q: 'What products are suitable for corporate gifts?', a: 'Choose high-utility cookware, insulated flasks/casseroles, or custom presentation combo sets based on your budget and headcount.' },
        { q: 'Can I request a formal quotation for bulk gifts?', a: 'Yes, KTECH provides written HSN & GST-compliant quotations within 24–48 hours through our Bulk Solutions desk.' }
      ])
    },
    {
      id: 'blog-03',
      title: 'Easy Care Tips to Keep Your LPG Gas Stove Long Lasting',
      slug: 'easy-care-tips-to-keep-your-lpg-gas-stove-long-lasting',
      category: 'Kitchen & Appliances',
      excerpt: 'Simple maintenance steps, burner cleaning methods, and glass care habits to maintain peak thermal efficiency and ensure kitchen safety.',
      content: `<p>Your toughened glass LPG cooktop runs multiple cycles every single day. With a few simple weekly habits, you can keep heavy forged brass burners delivering crisp blue flames while keeping glass surfaces spotless for years.</p><h2>1. Protect Toughened Glass From Thermal Shock</h2><p>Never wipe or splash cold water onto hot toughened glass immediately after simmering or frying. Allow the top panel to cool naturally for 10–15 minutes first, then wipe effortlessly with a damp microfiber cloth and mild dish soap.</p><h2>2. Keep Brass Burner Ports Unclogged</h2><ul><li>Soak removable forged brass burners once a month in warm soapy water with a spoon of vinegar or baking soda.</li><li>Gently brush off carbon buildup using a soft brass/nylon brush—avoid metal pins that widen precision gas jets.</li><li>Dry burners completely before seating them back to guarantee a clean blue flame that saves up to 15% LPG fuel.</li></ul><h2>3. Inspect Hobs, Knobs &amp; Spill Trays</h2><p>Empty stainless steel spill trays daily so boil-overs don't bake onto burner gaskets, and wipe ergonomically sealed control knobs with a dry cloth so rotation remains smooth and firm.</p>`,
      image: '/Images/Home/blog-lpg-gas-stove.jpg',
      banner_image: '/Images/LPG Gas Stoves/KTECH 3-Burner Toughened Glass Top LPG Gas Stove/KTECH_3_Burner_Toughened_Glass_Top_LPG_Gas_Stove.jpg',
      author: 'KTECH Technical Service Team',
      read_time: '3 min read',
      featured: 1,
      faqs: JSON.stringify([])
    },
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
      featured: 0,
      faqs: JSON.stringify([
        { q: 'What is the minimum order quantity for wedding return gifts?', a: 'MOQs start at 25 units or 15 boxed combo sets with tiered bulk pricing.' }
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
      faqs: JSON.stringify([])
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
      faqs: JSON.stringify([])
    }
  ];

  await db.execBatch(blogs.map(b => ({
    sql: `
      INSERT INTO blogs (id, title, slug, category, excerpt, content, image, banner_image, author, read_time, featured, faqs, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published')
      ON CONFLICT(id) DO UPDATE SET
        title = excluded.title, slug = excluded.slug, category = excluded.category,
        excerpt = excluded.excerpt, content = excluded.content, image = excluded.image,
        banner_image = excluded.banner_image, author = excluded.author, read_time = excluded.read_time,
        featured = excluded.featured, faqs = excluded.faqs
    `,
    params: [b.id, b.title, b.slug, b.category, b.excerpt, b.content, b.image, b.banner_image, b.author, b.read_time, b.featured, b.faqs]
  })));

  // 6. Default Site Pages SEO Metadata
  const pagesSeo = [
    {
      page_key: 'home',
      page_name: 'Homepage',
      path: '/',
      seo_title: 'KTECH Home Appliances | Quality Kitchenware, Cookware & Bulk Gifting',
      seo_description: 'Explore KTECH Home Appliances: Cookware, Tri-Ply Cookware, LPG Gas Stoves, Electrical Appliances, Insulated Hot & Lunch Boxes & Stainless Steel Combo Sets.',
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
      seo_title: 'Product Categories | 10 Kitchenware & Appliance Lines - KTECH',
      seo_description: 'Browse KTECH 10 official categories: Cookware, Tri-Ply Cookware, LPG Gas Stoves, Electrical Appliances, Dinner Sets, Drinkware, Insulated Hot Boxes, Insulated Lunch Boxes, Storage Containers & Stainless Steel Combo Sets.',
      seo_keywords: 'ktech categories, kitchen appliance categories, cookware collections',
      og_title: 'Browse KTECH Product Categories',
      og_description: 'Complete retail and wholesale range across 10 specialized kitchenware categories.',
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
      og_image: '/Images/Home/ktech-logo-hires.png',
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

  await db.execBatch(pagesSeo.map(p => ({
    sql: `
      INSERT INTO page_seo (page_key, page_name, path, seo_title, seo_description, seo_keywords, og_title, og_description, og_image, canonical_url, robots_meta)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(page_key) DO UPDATE SET
        seo_title = excluded.seo_title,
        seo_description = excluded.seo_description,
        og_title = excluded.og_title,
        og_description = excluded.og_description
    `,
    params: [p.page_key, p.page_name, p.path, p.seo_title, p.seo_description, p.seo_keywords, p.og_title, p.og_description, p.og_image, p.canonical_url, p.robots_meta]
  })));

  db.checkpoint();
  console.log(`Database seeded successfully (${db.mode}): ${categories.length} categories, ${rawProducts.length} products, ${stores.length} stores, ${blogs.length} blogs.`);
}

if (require.main === module) {
  seedDatabase().catch(err => {
    console.error('Seed error:', err);
    process.exit(1);
  });
}

module.exports = seedDatabase;
