import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import fs from 'fs';
import path from 'path';

export const ORDER_STATUSES = [
  'Pending',
  'Confirmed',
  'Processing',
  'Ready for delivery',
  'Shipped',
  'Delivered',
  'Cancelled',
] as const;

export const PAYMENT_STATUSES = [
  'Unpaid',
  'Awaiting verification',
  'Paid',
  'Refunded',
] as const;

export const CUSTOM_ORDER_STATUSES = [
  'Pending',
  'Accepted',
  'In Tailoring',
  'Ready',
  'Completed',
  'Rejected',
] as const;

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const DB_PATH = path.join(DATA_DIR, 'njstore.db');
export const UPLOADS_ROOT = path.resolve(process.cwd(), 'uploads');
export const PRODUCT_UPLOADS_DIR = path.join(UPLOADS_ROOT, 'products');
export const CUSTOM_UPLOADS_DIR = path.join(UPLOADS_ROOT, 'custom');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(PRODUCT_UPLOADS_DIR, { recursive: true });
fs.mkdirSync(CUSTOM_UPLOADS_DIR, { recursive: true });

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'owner',
      avatar_initials TEXT NOT NULL DEFAULT 'NJ',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admin_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token_hash TEXT NOT NULL UNIQUE,
      admin_id INTEGER NOT NULL,
      csrf_token TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
      ip_address TEXT,
      user_agent TEXT,
      FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON admin_sessions(token_hash);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON admin_sessions(expires_at);

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sku TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      price_rwf INTEGER NOT NULL CHECK(price_rwf >= 0),
      category_id INTEGER,
      sizes TEXT NOT NULL DEFAULT '[]',
      colors TEXT NOT NULL DEFAULT '[]',
      stock_qty INTEGER NOT NULL DEFAULT 0 CHECK(stock_qty >= 0),
      low_stock_threshold INTEGER NOT NULL DEFAULT 5 CHECK(low_stock_threshold >= 0),
      image_url TEXT NOT NULL DEFAULT '',
      is_trending INTEGER NOT NULL DEFAULT 0 CHECK(is_trending IN (0, 1)),
      is_new_arrival INTEGER NOT NULL DEFAULT 0 CHECK(is_new_arrival IN (0, 1)),
      is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      phone TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL DEFAULT 'Kigali',
      address TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      customer_id INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN (
        'Pending', 'Confirmed', 'Processing', 'Ready for delivery', 'Shipped', 'Delivered', 'Cancelled'
      )),
      payment_method TEXT NOT NULL DEFAULT 'Mobile Money (MTN MoMo)',
      payment_status TEXT NOT NULL DEFAULT 'Unpaid' CHECK(payment_status IN (
        'Unpaid', 'Awaiting verification', 'Paid', 'Refunded'
      )),
      momo_payer_phone TEXT NOT NULL DEFAULT '',
      momo_reference TEXT NOT NULL DEFAULT '',
      payment_verified_at TEXT,
      shipping_address TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      total_rwf INTEGER NOT NULL DEFAULT 0 CHECK(total_rwf >= 0),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE RESTRICT
    );

    CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      product_id INTEGER,
      product_name TEXT NOT NULL,
      unit_price_rwf INTEGER NOT NULL CHECK(unit_price_rwf >= 0),
      quantity INTEGER NOT NULL CHECK(quantity > 0),
      size TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT '',
      subtotal_rwf INTEGER NOT NULL CHECK(subtotal_rwf >= 0),
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);
    CREATE INDEX IF NOT EXISTS idx_order_items_product_id ON order_items(product_id);

    CREATE TABLE IF NOT EXISTS custom_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_number TEXT NOT NULL UNIQUE,
      customer_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      garment_type TEXT NOT NULL,
      description TEXT NOT NULL,
      measurements_json TEXT NOT NULL DEFAULT '{}',
      budget_rwf INTEGER NOT NULL DEFAULT 0 CHECK(budget_rwf >= 0),
      inspiration_image_url TEXT NOT NULL DEFAULT '',
      preferred_date TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN (
        'Pending', 'Accepted', 'In Tailoring', 'Ready', 'Completed', 'Rejected'
      )),
      admin_notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS newsletter_subscribers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      full_name TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL DEFAULT 'Storefront',
      status TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Active', 'Unsubscribed')),
      subscribed_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  ensureOrderPaymentColumns();
  syncEnvAdminOverride();
  seedInitialDataIfEmpty();
  backfillSeedPaymentStatuses();
  ensureExpandedCatalog();
}

function ensureOrderPaymentColumns() {
  const cols = db.prepare(`PRAGMA table_info(orders)`).all() as Array<{ name: string }>;
  const existing = new Set(cols.map((c) => c.name));

  if (!existing.has('payment_status')) {
    db.exec(
      `ALTER TABLE orders ADD COLUMN payment_status TEXT NOT NULL DEFAULT 'Unpaid'`
    );
  }
  if (!existing.has('momo_payer_phone')) {
    db.exec(
      `ALTER TABLE orders ADD COLUMN momo_payer_phone TEXT NOT NULL DEFAULT ''`
    );
  }
  if (!existing.has('momo_reference')) {
    db.exec(
      `ALTER TABLE orders ADD COLUMN momo_reference TEXT NOT NULL DEFAULT ''`
    );
  }
  if (!existing.has('payment_verified_at')) {
    db.exec(`ALTER TABLE orders ADD COLUMN payment_verified_at TEXT`);
  }
}

function backfillSeedPaymentStatuses() {
  // Update previously delivered seeded orders to Paid once if they are still Unpaid with no verification timestamp
  db.prepare(
    `UPDATE orders
     SET payment_status = 'Paid', payment_verified_at = updated_at
     WHERE status = 'Delivered' AND payment_status = 'Unpaid' AND payment_verified_at IS NULL AND momo_reference = ''`
  ).run();
}

function ensureExpandedCatalog() {
  const insertCat = db.prepare(
    `INSERT OR IGNORE INTO categories (name, slug, description) VALUES (?, ?, ?)`
  );
  insertCat.run('Footwear', 'footwear', 'Italian calfskin loafers, minimalist leather sneakers, and evening heels');
  insertCat.run('Streetwear', 'streetwear', 'Heavyweight structured cotton essentials and modern urban tailoring');

  const getCatId = (slug: string): number | null => {
    const row = db.prepare('SELECT id FROM categories WHERE slug = ?').get(slug) as { id: number } | undefined;
    return row ? row.id : null;
  };

  const insertProd = db.prepare(`
    INSERT OR IGNORE INTO products (
      sku, name, description, price_rwf, category_id, sizes, colors,
      stock_qty, low_stock_threshold, image_url, is_trending, is_new_arrival, is_active, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, datetime('now'))
  `);

  const additions = [
    {
      sku: 'NJ-TRC-009',
      name: 'Noir Belted Wool Trench Coat',
      description:
        'Full-length structured wool overcoat featuring classic storm flap detailing, horn buttons, belted waist with antique brass buckle, and satin sleeve lining.',
      price_rwf: 275000,
      slug: 'tailoring',
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['Obsidian Black', 'Charcoal'],
      stock_qty: 8,
      threshold: 3,
      img: '/src/assets/images/prod_trench_coat_1797951909590.jpg',
      trending: 1,
      newArr: 1,
    },
    {
      sku: 'NJ-STR-010',
      name: 'Monolith Boxy Hoodie & Trouser Set',
      description:
        'Luxury heavyweight 480gsm cotton fleece hoodie with dropped shoulders styled alongside crisp wide-leg tailored black trousers for elevated urban dressing.',
      price_rwf: 145000,
      slug: 'streetwear',
      sizes: ['XS', 'S', 'M', 'L', 'XL'],
      colors: ['Washed Charcoal', 'Obsidian Black'],
      stock_qty: 18,
      threshold: 5,
      img: '/src/assets/images/prod_streetwear_set_1797951910731.jpg',
      trending: 1,
      newArr: 1,
    },
    {
      sku: 'NJ-LIN-011',
      name: 'Alabaster Double-Breasted Linen Suit',
      description:
        'Breathable Belgian pure linen summer suit in relaxed tailoring with pearl buttons, patch pockets, and cuffed pleated trousers suited for warm Kigali afternoons.',
      price_rwf: 310000,
      slug: 'resort-silk',
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['Ivory White', 'Warm Sand'],
      stock_qty: 7,
      threshold: 3,
      img: '/src/assets/images/prod_linen_suit_1797951910329.jpg',
      trending: 0,
      newArr: 1,
    },
    {
      sku: 'NJ-SHU-012',
      name: 'Gilded Horsebit Calfskin Loafers',
      description:
        'Handcrafted black full-grain calfskin dress loafers finished with brushed antique gold horsebit hardware, leather-lined insoles, and stacked wooden heels.',
      price_rwf: 165000,
      slug: 'footwear',
      sizes: ['39', '40', '41', '42', '43', '44', '45'],
      colors: ['Obsidian Black'],
      stock_qty: 12,
      threshold: 4,
      img: '/src/assets/images/prod_leather_loafers_1797951909366.jpg',
      trending: 1,
      newArr: 1,
    },
    {
      sku: 'NJ-SHU-013',
      name: 'Minimalist Alabaster Leather Sneakers',
      description:
        'Clean architectural low-top sneakers cut from smooth Italian nappa leather with contrasting obsidian heel tabs, waxed cotton laces, and stitched cream cupsoles.',
      price_rwf: 135000,
      slug: 'footwear',
      sizes: ['37', '38', '39', '40', '41', '42', '43', '44'],
      colors: ['White / Obsidian'],
      stock_qty: 20,
      threshold: 5,
      img: '/src/assets/images/prod_luxury_sneakers_1797951910246.jpg',
      trending: 1,
      newArr: 1,
    },
    {
      sku: 'NJ-SHU-014',
      name: 'Aurelia Satin Ankle-Strap Heels',
      description:
        'Evening pointed-toe stiletto pumps crafted in matte black duchesse satin with slender metallic gold leather ankle straps and cushioned arch support.',
      price_rwf: 148000,
      slug: 'footwear',
      sizes: ['36', '37', '38', '39', '40', '41'],
      colors: ['Black / Antique Gold'],
      stock_qty: 10,
      threshold: 3,
      img: '/src/assets/images/prod_gold_heels_1797951912323.jpg',
      trending: 1,
      newArr: 1,
    },
    {
      sku: 'NJ-SHU-015',
      name: 'Airforce',
      description:
        'Classic triple-white smooth leather low-top court sneakers featuring a perforated toe box, padded ankle collar, and chunky stitched rubber cupsole built for everyday versatility.',
      price_rwf: 85000,
      slug: 'footwear',
      sizes: ['37', '38', '39', '40', '41', '42', '43', '44', '45'],
      colors: ['Triple White', 'Obsidian Black'],
      stock_qty: 24,
      threshold: 6,
      img: '/src/assets/images/prod_shoe_airforce_1797952052253.jpg',
      trending: 1,
      newArr: 1,
    },
    {
      sku: 'NJ-SHU-016',
      name: 'Addizello',
      description:
        'Lightweight aerodynamic performance runners engineered with breathable black-and-ivory mesh uppers, brushed gold side detailing, and responsive cushioned foam midsoles.',
      price_rwf: 115000,
      slug: 'footwear',
      sizes: ['38', '39', '40', '41', '42', '43', '44', '45'],
      colors: ['Black / Gold / Ivory'],
      stock_qty: 16,
      threshold: 4,
      img: '/src/assets/images/prod_shoe_addizello_1797952054807.jpg',
      trending: 1,
      newArr: 1,
    },
    {
      sku: 'NJ-SHU-017',
      name: 'Dr. Martine',
      description:
        'Iconic polished black full-grain leather 8-eyelet lace-up combat boots crafted with chunky grooved lug soles and signature warm amber welt stitching.',
      price_rwf: 140000,
      slug: 'footwear',
      sizes: ['37', '38', '39', '40', '41', '42', '43', '44'],
      colors: ['Polished Black'],
      stock_qty: 14,
      threshold: 4,
      img: '/src/assets/images/prod_shoe_drmartine_1797952053206.jpg',
      trending: 1,
      newArr: 1,
    },
    {
      sku: 'NJ-SHU-018',
      name: 'Timberland',
      description:
        'Rugged classic 6-inch wheat-tan nubuck waterproof boots featuring a padded espresso leather collar, brass hexagonal eyelets, braided laces, and high-grip lug rubber soles.',
      price_rwf: 160000,
      slug: 'footwear',
      sizes: ['38', '39', '40', '41', '42', '43', '44', '45'],
      colors: ['Wheat Nubuck', 'Obsidian Black'],
      stock_qty: 11,
      threshold: 3,
      img: '/src/assets/images/prod_shoe_timberland_1797952054358.jpg',
      trending: 1,
      newArr: 1,
    },
    {
      sku: 'NJ-CST-019',
      name: 'Emerald Double-Breasted Costume Suit',
      description:
        'Full two-piece tailored suit cut in deep emerald worsted wool featuring sharp peak lapels, dark horn buttons, crisp cuffed trousers, and satin interior lining.',
      price_rwf: 260000,
      slug: 'tailoring',
      sizes: ['S', 'M', 'L', 'XL', 'XXL'],
      colors: ['Emerald Green', 'Forest Green'],
      stock_qty: 10,
      threshold: 3,
      img: '/src/assets/images/costume_emerald_suit_1797954307446.jpg',
      trending: 1,
      newArr: 1,
    },
    {
      sku: 'NJ-CST-020',
      name: 'Burgundy Peak-Lapel Costume Suit',
      description:
        'Refined two-piece wine-red tailored suit crafted from smooth wool twill with subtle satin lapel trim, structured shoulders, and tapered dress trousers.',
      price_rwf: 255000,
      slug: 'tailoring',
      sizes: ['S', 'M', 'L', 'XL', 'XXL'],
      colors: ['Burgundy Wine', 'Deep Oxblood'],
      stock_qty: 9,
      threshold: 3,
      img: '/src/assets/images/costume_burgundy_suit_1797954306864.jpg',
      trending: 1,
      newArr: 1,
    },
    {
      sku: 'NJ-CST-021',
      name: 'Royal Navy Three-Piece Costume Suit',
      description:
        'Classic three-piece tailored suit including fitted waistcoat, notch-lapel blazer, and pleated trousers in rich royal navy worsted wool.',
      price_rwf: 295000,
      slug: 'tailoring',
      sizes: ['S', 'M', 'L', 'XL', 'XXL'],
      colors: ['Royal Navy', 'Midnight Blue'],
      stock_qty: 12,
      threshold: 4,
      img: '/src/assets/images/costume_royal_navy_suit_1797954308401.jpg',
      trending: 1,
      newArr: 1,
    },
    {
      sku: 'NJ-CST-022',
      name: 'Camel Double-Breasted Costume Suit',
      description:
        'Warm sand-camel cashmere-blend double-breasted suit featuring broad peak lapels, tortoiseshell buttons, and sharply cuffed trousers.',
      price_rwf: 270000,
      slug: 'tailoring',
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['Warm Camel', 'Sand Beige'],
      stock_qty: 8,
      threshold: 3,
      img: '/src/assets/images/costume_camel_suit_1797954308838.jpg',
      trending: 1,
      newArr: 1,
    },
    {
      sku: 'NJ-CST-023',
      name: 'Charcoal Pinstripe Costume Suit',
      description:
        'Boardroom-ready slate charcoal pinstripe double-breasted suit with precision-cut peak lapels, full cupro lining, and tailored cuffed trousers.',
      price_rwf: 265000,
      slug: 'tailoring',
      sizes: ['S', 'M', 'L', 'XL', 'XXL'],
      colors: ['Charcoal Pinstripe', 'Slate Grey'],
      stock_qty: 11,
      threshold: 3,
      img: '/src/assets/images/costume_charcoal_suit_1797954308450.jpg',
      trending: 1,
      newArr: 1,
    },
    {
      sku: 'NJ-CST-024',
      name: 'Powder Blue Tailored Costume Suit',
      description:
        'Modern slim-cut two-piece costume suit crafted in breathable steel powder-blue wool with crisp peak lapels and mother-of-pearl buttons.',
      price_rwf: 245000,
      slug: 'tailoring',
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['Powder Blue', 'Steel Blue'],
      stock_qty: 10,
      threshold: 3,
      img: '/src/assets/images/costume_sky_blue_suit_1797954309555.jpg',
      trending: 1,
      newArr: 1,
    },
  ];

  for (const item of additions) {
    insertProd.run(
      item.sku,
      item.name,
      item.description,
      item.price_rwf,
      getCatId(item.slug),
      JSON.stringify(item.sizes),
      JSON.stringify(item.colors),
      item.stock_qty,
      item.threshold,
      item.img,
      item.trending,
      item.newArr
    );
  }
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'NJ';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function syncEnvAdminOverride() {
  const envPassword = (process.env.ADMIN_PASSWORD || '').trim();
  if (!envPassword) return;
  const envEmail = (process.env.ADMIN_EMAIL || 'admin@njstore.rw').trim().toLowerCase();
  const envName = 'NJ Store Director';
  const existing = db
    .prepare('SELECT id, email, password_hash FROM admins WHERE email = ?')
    .get(envEmail) as { id: number; email: string; password_hash: string } | undefined;

  if (!existing) {
    const hash = bcrypt.hashSync(envPassword, 12);
    db.prepare(
      `INSERT INTO admins (name, email, password_hash, role, avatar_initials)
       VALUES (?, ?, ?, 'owner', ?)`
    ).run(envName, envEmail, hash, getInitials(envName));
  } else if (!bcrypt.compareSync(envPassword, existing.password_hash)) {
    const hash = bcrypt.hashSync(envPassword, 12);
    db.prepare(
      `UPDATE admins SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(hash, existing.id);
    // Invalidate previous sessions when env password changes
    db.prepare('DELETE FROM admin_sessions WHERE admin_id = ?').run(existing.id);
  }
}

export function isEnvAdminConfigured(): boolean {
  return Boolean((process.env.ADMIN_PASSWORD || '').trim());
}

export function getAdminCount(): number {
  const row = db.prepare('SELECT COUNT(*) as count FROM admins').get() as { count: number };
  return row.count;
}

export function computeInitials(name: string): string {
  return getInitials(name);
}

function isoDaysAgo(daysAgo: number, hour = 11, minute = 20): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - daysAgo);
  d.setUTCHours(hour, minute, 0, 0);
  return d.toISOString().replace('T', ' ').slice(0, 19);
}

function isoMonthsAgo(monthsAgo: number, day = 14, hour = 14): string {
  const d = new Date();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - monthsAgo);
  const maxDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, maxDay));
  d.setUTCHours(hour, 15, 0, 0);
  return d.toISOString().replace('T', ' ').slice(0, 19);
}

function seedInitialDataIfEmpty() {
  const productCount = (db.prepare('SELECT COUNT(*) as c FROM products').get() as { c: number }).c;
  if (productCount > 0) return;

  const seedTx = db.transaction(() => {
    const insertCategory = db.prepare(
      `INSERT INTO categories (name, slug, description) VALUES (?, ?, ?)`
    );
    const categories = [
      ['Tailoring', 'tailoring', 'Structured blazers, suiting, and architectural outerwear'],
      ['Eveningwear', 'eveningwear', 'Silk satin gowns, draped silhouettes, and gala attire'],
      ['Heritage Couture', 'heritage-couture', 'Contemporary East African tailoring with gold embroidery'],
      ['Leather Goods', 'leather-goods', 'Full-grain structured travel bags and small accessories'],
      ['Resort & Silk', 'resort-silk', 'Lightweight linen and raw silk separates for warm evenings'],
    ];
    const catIds: Record<string, number> = {};
    for (const [name, slug, desc] of categories) {
      const res = insertCategory.run(name, slug, desc);
      catIds[slug] = Number(res.lastInsertRowid);
    }

    const insertProduct = db.prepare(`
      INSERT INTO products (
        sku, name, description, price_rwf, category_id, sizes, colors,
        stock_qty, low_stock_threshold, image_url, is_trending, is_new_arrival, is_active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);

    const products = [
      {
        sku: 'NJ-BLZ-001',
        name: 'Obsidian Double-Breasted Wool Blazer',
        description:
          'Precision-cut from 320gsm virgin merino wool with sharp peak lapels, full cupro lining, and six matte brushed gold buttons crafted for evening and executive wear.',
        price_rwf: 185000,
        cat: 'tailoring',
        sizes: ['XS', 'S', 'M', 'L', 'XL'],
        colors: ['Obsidian Black', 'Deep Charcoal'],
        stock_qty: 14,
        threshold: 5,
        img: '/src/assets/images/prod_obsidian_blazer_1797951162144.jpg',
        trending: 1,
        newArr: 1,
        created: isoMonthsAgo(5, 3),
      },
      {
        sku: 'NJ-GWN-002',
        name: 'Kigali Ivory Silk Draped Gown',
        description:
          'Architectural floor-length gown draped in heavy champagne silk charmeuse with an asymmetrical pleated neckline and sculpted waist contour.',
        price_rwf: 340000,
        cat: 'eveningwear',
        sizes: ['XS', 'S', 'M', 'L'],
        colors: ['Ivory Champagne', 'Pearl White'],
        stock_qty: 4,
        threshold: 5,
        img: '/src/assets/images/prod_ivory_silk_gown_1797951162500.jpg',
        trending: 1,
        newArr: 1,
        created: isoMonthsAgo(4, 11),
      },
      {
        sku: 'NJ-KFT-003',
        name: 'Aurelia Gold-Embroidered Tunic Jacket',
        description:
          'Contemporary mandarin-collar tunic coat in dense black wool-crepe finished with hand-guided antique gold geometric embroidery along the placket and cuffs.',
        price_rwf: 265000,
        cat: 'heritage-couture',
        sizes: ['S', 'M', 'L', 'XL'],
        colors: ['Black / Antique Gold'],
        stock_qty: 9,
        threshold: 4,
        img: '/src/assets/images/prod_gold_kaftan_1797951161947.jpg',
        trending: 1,
        newArr: 0,
        created: isoMonthsAgo(6, 18),
      },
      {
        sku: 'NJ-BAG-004',
        name: 'Noir Full-Grain Leather Weekender',
        description:
          'Structured overnight duffle sculpted in vegetable-tanned matte black leather with solid brushed brass zippers, reinforced bottom studs, and detachable shoulder strap.',
        price_rwf: 220000,
        cat: 'leather-goods',
        sizes: ['One Size'],
        colors: ['Matte Black', 'Espresso'],
        stock_qty: 3,
        threshold: 5,
        img: '/src/assets/images/prod_leather_weekender_1797951163961.jpg',
        trending: 1,
        newArr: 0,
        created: isoMonthsAgo(7, 8),
      },
      {
        sku: 'NJ-TRS-005',
        name: 'Sovereign High-Waist Pleated Trousers',
        description:
          'Fluid wide-leg tailored trousers with double forward pleats, side buckle adjusters, and weighted hem for effortless vertical drape.',
        price_rwf: 95000,
        cat: 'tailoring',
        sizes: ['XS', 'S', 'M', 'L', 'XL'],
        colors: ['Obsidian Black', 'Alabaster'],
        stock_qty: 22,
        threshold: 6,
        img: '/src/assets/images/prod_obsidian_blazer_1797951162144.jpg',
        trending: 0,
        newArr: 1,
        created: isoMonthsAgo(2, 5),
      },
      {
        sku: 'NJ-KFT-006',
        name: 'Imigongo Crest Ceremonial Coat',
        description:
          'Limited-run structured evening overcoat pairing matte jet gabardine with understated metallic gold trim inspired by Rwandan geometric craft.',
        price_rwf: 295000,
        cat: 'heritage-couture',
        sizes: ['M', 'L', 'XL'],
        colors: ['Jet Black / Gold'],
        stock_qty: 0,
        threshold: 3,
        img: '/src/assets/images/prod_gold_kaftan_1797951161947.jpg',
        trending: 1,
        newArr: 0,
        created: isoMonthsAgo(8, 22),
      },
      {
        sku: 'NJ-SLK-007',
        name: 'Champagne Bias-Cut Silk Slip Dress',
        description:
          'Minimalist ankle-grazing slip dress cut strictly on the bias from pure mulberry silk satin with fine rouleau straps.',
        price_rwf: 155000,
        cat: 'resort-silk',
        sizes: ['XS', 'S', 'M', 'L'],
        colors: ['Champagne', 'Obsidian Black'],
        stock_qty: 2,
        threshold: 5,
        img: '/src/assets/images/prod_ivory_silk_gown_1797951162500.jpg',
        trending: 0,
        newArr: 1,
        created: isoMonthsAgo(1, 16),
      },
      {
        sku: 'NJ-BAG-008',
        name: 'Atelier Structured Leather Portfolio',
        description:
          'Slim zipped document and laptop folio crafted from matching full-grain black pebble leather with suede interior pocket.',
        price_rwf: 125000,
        cat: 'leather-goods',
        sizes: ['14 inch', '16 inch'],
        colors: ['Matte Black'],
        stock_qty: 16,
        threshold: 4,
        img: '/src/assets/images/prod_leather_weekender_1797951163961.jpg',
        trending: 0,
        newArr: 1,
        created: isoMonthsAgo(1, 2),
      },
    ];

    const prodMap: Array<{ id: number; name: string; price: number; sizes: string[]; colors: string[] }> = [];
    for (const p of products) {
      const res = insertProduct.run(
        p.sku,
        p.name,
        p.description,
        p.price_rwf,
        catIds[p.cat],
        JSON.stringify(p.sizes),
        JSON.stringify(p.colors),
        p.stock_qty,
        p.threshold,
        p.img,
        p.trending,
        p.newArr,
        p.created
      );
      prodMap.push({
        id: Number(res.lastInsertRowid),
        name: p.name,
        price: p.price_rwf,
        sizes: p.sizes,
        colors: p.colors,
      });
    }

    const insertCustomer = db.prepare(`
      INSERT INTO customers (full_name, email, phone, city, address, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const customersData = [
      ['Diane Uwimana', 'diane.uwimana@kigalimail.rw', '+250788412901', 'Kigali', 'KG 9 Ave, Nyarutarama', isoMonthsAgo(9, 4)],
      ['Jean-Claude Habimana', 'jc.habimana@rwandaexec.rw', '+250788520144', 'Kigali', 'KN 3 Rd, Kiyovu', isoMonthsAgo(8, 12)],
      ['Aline Mukamana', 'aline.mukamana@outlook.com', '+250783219804', 'Kigali', 'KG 14 Ave, Kimihurura', isoMonthsAgo(7, 20)],
      ['Eric Niyonzima', 'eric.niyonzima@gmail.com', '+250788771235', 'Musanze', 'RN4 Main Blvd, Muhoza', isoMonthsAgo(6, 7)],
      ['Clarisse Ingabire', 'clarisse.ingabire@kigali.org', '+250789103452', 'Kigali', 'KG 28 St, Kacyiru', isoMonthsAgo(5, 19)],
      ['Patrick Mugisha', 'patrick.mugisha@studio.rw', '+250788339017', 'Rubavu', 'Lake Kivu Ave, Gisenyi', isoMonthsAgo(4, 9)],
      ['Sandrine Mutoni', 'sandrine.mutoni@gmail.com', '+250782664180', 'Kigali', 'KK 15 Ave, Kicukiro', isoMonthsAgo(2, 11)],
      ['David Kayitesi', 'david.kayitesi@horizon.rw', '+250788918204', 'Kigali', 'KG 7 Ave, Rugando', isoDaysAgo(18)],
    ];

    const customerIds: number[] = [];
    for (const c of customersData) {
      const res = insertCustomer.run(...c);
      customerIds.push(Number(res.lastInsertRowid));
    }

    const insertOrder = db.prepare(`
      INSERT INTO orders (
        order_number, customer_id, status, payment_method, shipping_address, notes, total_rwf, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertItem = db.prepare(`
      INSERT INTO order_items (
        order_id, product_id, product_name, unit_price_rwf, quantity, size, color, subtotal_rwf
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const seededOrders: Array<{
      num: string;
      custIdx: number;
      status: string;
      payment: string;
      notes: string;
      date: string;
      items: Array<{ prodIdx: number; qty: number }>;
    }> = [
      // Earlier months for full 12-month revenue curve
      { num: 'NJ-2026-1001', custIdx: 0, status: 'Delivered', payment: 'Bank Transfer', notes: 'Gift box requested', date: isoMonthsAgo(10, 12), items: [{ prodIdx: 0, qty: 1 }, { prodIdx: 4, qty: 1 }] },
      { num: 'NJ-2026-1002', custIdx: 1, status: 'Delivered', payment: 'Visa / Mastercard', notes: '', date: isoMonthsAgo(9, 15), items: [{ prodIdx: 2, qty: 1 }, { prodIdx: 3, qty: 1 }] },
      { num: 'NJ-2026-1003', custIdx: 2, status: 'Delivered', payment: 'Mobile Money (MTN MoMo)', notes: '', date: isoMonthsAgo(8, 22), items: [{ prodIdx: 1, qty: 1 }] },
      { num: 'NJ-2026-1004', custIdx: 3, status: 'Delivered', payment: 'Mobile Money (MTN MoMo)', notes: 'Courier to Musanze', date: isoMonthsAgo(7, 10), items: [{ prodIdx: 5, qty: 1 }, { prodIdx: 7, qty: 1 }] },
      { num: 'NJ-2026-1005', custIdx: 4, status: 'Delivered', payment: 'Visa / Mastercard', notes: '', date: isoMonthsAgo(6, 18), items: [{ prodIdx: 0, qty: 2 }, { prodIdx: 4, qty: 1 }] },
      { num: 'NJ-2026-1006', custIdx: 5, status: 'Delivered', payment: 'Airtel Money', notes: '', date: isoMonthsAgo(5, 7), items: [{ prodIdx: 3, qty: 2 }] },
      { num: 'NJ-2026-1007', custIdx: 0, status: 'Delivered', payment: 'Bank Transfer', notes: 'VIP tailoring hem', date: isoMonthsAgo(4, 19), items: [{ prodIdx: 1, qty: 1 }, { prodIdx: 2, qty: 1 }] },
      { num: 'NJ-2026-1008', custIdx: 1, status: 'Delivered', payment: 'Visa / Mastercard', notes: '', date: isoMonthsAgo(3, 14), items: [{ prodIdx: 0, qty: 2 }, { prodIdx: 7, qty: 2 }] },
      { num: 'NJ-2026-1009', custIdx: 2, status: 'Delivered', payment: 'Mobile Money (MTN MoMo)', notes: '', date: isoMonthsAgo(2, 20), items: [{ prodIdx: 2, qty: 2 }, { prodIdx: 4, qty: 2 }] },
      { num: 'NJ-2026-1010', custIdx: 6, status: 'Cancelled', payment: 'Mobile Money (MTN MoMo)', notes: 'Customer requested size exchange as new order', date: isoMonthsAgo(2, 8), items: [{ prodIdx: 6, qty: 1 }] },
      { num: 'NJ-2026-1011', custIdx: 4, status: 'Delivered', payment: 'Visa / Mastercard', notes: '', date: isoMonthsAgo(1, 23), items: [{ prodIdx: 1, qty: 2 }, { prodIdx: 3, qty: 1 }] },
      { num: 'NJ-2026-1012', custIdx: 3, status: 'Delivered', payment: 'Bank Transfer', notes: '', date: isoMonthsAgo(1, 9), items: [{ prodIdx: 0, qty: 1 }, { prodIdx: 5, qty: 1 }] },
      // Recent 14 days for crisp daily sales chart & operational queue
      { num: 'NJ-2026-1013', custIdx: 5, status: 'Delivered', payment: 'Mobile Money (MTN MoMo)', notes: '', date: isoDaysAgo(12, 10), items: [{ prodIdx: 2, qty: 1 }] },
      { num: 'NJ-2026-1014', custIdx: 0, status: 'Delivered', payment: 'Visa / Mastercard', notes: 'Afternoon delivery preferred', date: isoDaysAgo(10, 15), items: [{ prodIdx: 0, qty: 1 }, { prodIdx: 7, qty: 1 }] },
      { num: 'NJ-2026-1015', custIdx: 7, status: 'Delivered', payment: 'Mobile Money (MTN MoMo)', notes: '', date: isoDaysAgo(8, 12), items: [{ prodIdx: 3, qty: 1 }] },
      { num: 'NJ-2026-1016', custIdx: 6, status: 'Shipped', payment: 'Mobile Money (MTN MoMo)', notes: 'Call on arrival', date: isoDaysAgo(5, 16), items: [{ prodIdx: 6, qty: 1 }, { prodIdx: 4, qty: 1 }] },
      { num: 'NJ-2026-1017', custIdx: 2, status: 'Ready for delivery', payment: 'Visa / Mastercard', notes: 'Garment bag included', date: isoDaysAgo(3, 14), items: [{ prodIdx: 1, qty: 1 }] },
      { num: 'NJ-2026-1018', custIdx: 1, status: 'Processing', payment: 'Bank Transfer', notes: 'Sleeve length adjusted +1cm', date: isoDaysAgo(2, 11), items: [{ prodIdx: 0, qty: 1 }, { prodIdx: 2, qty: 1 }] },
      { num: 'NJ-2026-1019', custIdx: 4, status: 'Confirmed', payment: 'Mobile Money (MTN MoMo)', notes: '', date: isoDaysAgo(1, 17), items: [{ prodIdx: 4, qty: 2 }, { prodIdx: 7, qty: 1 }] },
      { num: 'NJ-2026-1020', custIdx: 7, status: 'Pending', payment: 'Cash on Delivery', notes: 'Please confirm stock before dispatch', date: isoDaysAgo(0, 9), items: [{ prodIdx: 2, qty: 1 }, { prodIdx: 3, qty: 1 }] },
      { num: 'NJ-2026-1021', custIdx: 6, status: 'Pending', payment: 'Mobile Money (MTN MoMo)', notes: 'Birthday gift note: For Grace', date: isoDaysAgo(0, 12), items: [{ prodIdx: 0, qty: 1 }] },
    ];

    for (const o of seededOrders) {
      let total = 0;
      const computedItems = o.items.map((it) => {
        const prod = prodMap[it.prodIdx];
        const sub = prod.price * it.qty;
        total += sub;
        return {
          productId: prod.id,
          productName: prod.name,
          unitPrice: prod.price,
          quantity: it.qty,
          size: prod.sizes[Math.min(1, prod.sizes.length - 1)] || 'M',
          color: prod.colors[0] || 'Black',
          subtotal: sub,
        };
      });
      const custAddress = customersData[o.custIdx][4] + ', ' + customersData[o.custIdx][3];
      const orderRes = insertOrder.run(
        o.num,
        customerIds[o.custIdx],
        o.status,
        o.payment,
        custAddress,
        o.notes,
        total,
        o.date,
        o.date
      );
      const orderId = Number(orderRes.lastInsertRowid);
      for (const ci of computedItems) {
        insertItem.run(orderId, ci.productId, ci.productName, ci.unitPrice, ci.quantity, ci.size, ci.color, ci.subtotal);
      }
    }

    const insertCustom = db.prepare(`
      INSERT INTO custom_orders (
        request_number, customer_name, email, phone, garment_type, description,
        measurements_json, budget_rwf, inspiration_image_url, preferred_date, status, admin_notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const customRequests = [
      [
        'CST-2026-041',
        'Keza Nadine',
        'keza.nadine@gmail.com',
        '+250788654312',
        'Bespoke Bridal Reception Gown',
        'Ivory heavy crepe gown with structured architectural shoulder drape, subtle antique gold beadwork along the back spine, and floor-sweeping train.',
        JSON.stringify({ bust: '88 cm', waist: '66 cm', hips: '95 cm', shoulder: '38 cm', length: '152 cm' }),
        650000,
        '/src/assets/images/prod_ivory_silk_gown_1797951162500.jpg',
        '2027-02-14',
        'Pending',
        'Awaiting fabric swatch confirmation with client.',
        isoDaysAgo(2),
      ],
      [
        'CST-2026-042',
        'Emmanuel Gasana',
        'e.gasana@kigaliventures.rw',
        '+250788901234',
        'Custom Double-Breasted Dinner Suit',
        'Peak-lapel midnight black wool suit with satin facings, brushed brass buttons, and monogrammed interior lining for an annual summit gala.',
        JSON.stringify({ chest: '104 cm', waist: '86 cm', shoulder: '47 cm', sleeve: '65 cm', inseam: '82 cm' }),
        480000,
        '/src/assets/images/custom_couture_atelier_1797951164401.jpg',
        '2027-01-28',
        'In Tailoring',
        'First canvas fitting completed on Tuesday.',
        isoDaysAgo(6),
      ],
      [
        'CST-2026-043',
        'Sonia Umutesi',
        'sonia.umutesi@outlook.com',
        '+250783445990',
        'Gold-Embroidered Heritage Tunic Set',
        'Tailored long black tunic and tapered trousers featuring custom geometric gold thread border matching family ceremony motif.',
        JSON.stringify({ bust: '92 cm', waist: '72 cm', hips: '99 cm', sleeve: '60 cm', trouserLength: '102 cm' }),
        390000,
        '/src/assets/images/prod_gold_kaftan_1797951161947.jpg',
        '2027-01-19',
        'Pending',
        '',
        isoDaysAgo(1),
      ],
      [
        'CST-2026-044',
        'Thierry Ndayishimiye',
        'thierry.n@mail.rw',
        '+250788212478',
        'Minimalist Overcoat',
        'Floor-length obsidian wool-cashmere coat with concealed horn buttons and structured shoulders.',
        JSON.stringify({ chest: '98 cm', shoulder: '45 cm', coatLength: '118 cm' }),
        520000,
        '/src/assets/images/prod_obsidian_blazer_1797951162144.jpg',
        '2027-01-05',
        'Accepted',
        'Deposit received. Cutting pattern next week.',
        isoDaysAgo(9),
      ],
    ];
    for (const r of customRequests) {
      insertCustom.run(...r);
    }

    const insertSubscriber = db.prepare(`
      INSERT INTO newsletter_subscribers (email, full_name, source, status, subscribed_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    const subs = [
      ['diane.uwimana@kigalimail.rw', 'Diane Uwimana', 'Checkout', 'Active', isoMonthsAgo(6, 5)],
      ['aline.mukamana@outlook.com', 'Aline Mukamana', 'Storefront Footer', 'Active', isoMonthsAgo(5, 11)],
      ['ornella.k@gmail.com', 'Ornella Kalisa', 'Lookbook Launch', 'Active', isoMonthsAgo(4, 18)],
      ['fabrice.r@kigali.rw', 'Fabrice Rugira', 'Storefront Footer', 'Active', isoMonthsAgo(3, 2)],
      ['mireille.u@yahoo.com', 'Mireille Uwineza', 'Custom Atelier', 'Active', isoMonthsAgo(2, 24)],
      ['christian.h@studio.rw', 'Christian Hakizimana', 'Storefront Footer', 'Active', isoMonthsAgo(1, 14)],
      ['grace.m@gmail.com', 'Grace Mutesi', 'Lookbook Launch', 'Active', isoDaysAgo(11)],
      ['samuel.n@horizon.rw', 'Samuel Nkusi', 'Storefront Footer', 'Active', isoDaysAgo(4)],
      ['yvette.i@mail.rw', 'Yvette Ishimwe', 'Storefront Footer', 'Unsubscribed', isoMonthsAgo(4, 3)],
      ['pascal.t@gmail.com', 'Pascal Tuyishime', 'Checkout', 'Active', isoDaysAgo(1)],
    ];
    for (const s of subs) {
      insertSubscriber.run(...s);
    }
  });

  seedTx();
}
