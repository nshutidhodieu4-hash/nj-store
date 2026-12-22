import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  db,
  initDatabase,
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  CUSTOM_ORDER_STATUSES,
  PRODUCT_UPLOADS_DIR,
  CUSTOM_UPLOADS_DIR,
  UPLOADS_ROOT,
  getAdminCount,
  isEnvAdminConfigured,
  computeInitials,
} from './server/db.ts';
import {
  SESSION_COOKIE_NAME,
  createSession,
  destroySession,
  requireAdminAuth,
  requireCsrf,
  verifyOrigin,
  verifyImageMagicBytes,
  safeDeleteUpload,
  sanitizeCsvCell,
  isValidEmail,
  isSafeImageUrl,
  sanitizePhoneForWhatsApp,
} from './server/security.ts';

initDatabase();

const app = express();
const PORT = Number(process.env.PORT || 3000);

// Trust proxy so rate limiting and protocol headers work behind Cloud Run / reverse proxy
app.set('trust proxy', 1);
app.disable('x-powered-by');

// Security headers (never set X-Frame-Options so AI Studio preview iframe works properly)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use(cookieParser());

// Serve validated uploaded images safely from /uploads
app.use(
  '/uploads',
  (req, res, next) => {
    const ext = path.extname(req.path).toLowerCase();
    if (!['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
      return res.status(403).end();
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    next();
  },
  express.static(UPLOADS_ROOT, {
    dotfiles: 'deny',
    index: false,
    fallthrough: false,
  })
);

// Rate limiters
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again in 15 minutes.' },
});

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 180,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down.' },
});

const publicSubmitLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many submissions. Please try again later.' },
});

app.use('/api/', apiLimiter);

// Multer storage factory with randomized UUID filenames & strict size/MIME guard
function createImageUploader(targetDir: string) {
  return multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, targetDir),
      filename: (_req, _file, cb) => cb(null, `${crypto.randomUUID()}.upload`),
    }),
    limits: {
      fileSize: 5 * 1024 * 1024, // 5 MB max
      files: 1,
    },
    fileFilter: (_req, file, cb) => {
      const allowed = ['image/jpeg', 'image/png', 'image/webp'];
      if (!allowed.includes(file.mimetype)) {
        return cb(new Error('Only JPG, PNG, and WEBP image files are permitted.'));
      }
      cb(null, true);
    },
  });
}

const uploadProductImage = createImageUploader(PRODUCT_UPLOADS_DIR);
const uploadCustomImage = createImageUploader(CUSTOM_UPLOADS_DIR);

function finalizeValidatedUpload(
  file: Express.Multer.File,
  targetDir: string,
  publicPrefix: string
): { url: string } {
  const check = verifyImageMagicBytes(file.path);
  if (!check.valid) {
    try {
      fs.unlinkSync(file.path);
    } catch {
      // ignore
    }
    throw new Error('Uploaded file failed image signature verification.');
  }
  const finalName = `${crypto.randomUUID()}${check.ext}`;
  const resolvedBase = path.resolve(targetDir);
  const finalPath = path.resolve(resolvedBase, finalName);
  if (!finalPath.startsWith(resolvedBase + path.sep)) {
    try {
      fs.unlinkSync(file.path);
    } catch {
      // ignore
    }
    throw new Error('Invalid destination path.');
  }
  fs.renameSync(file.path, finalPath);
  return { url: `${publicPrefix}/${finalName}` };
}

function parseJsonArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((v) => String(v).trim()).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function parseJsonObject(raw: string): Record<string, string> {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (v !== null && v !== undefined && String(v).trim()) {
        out[String(k).slice(0, 40)] = String(v).slice(0, 60);
      }
    }
    return out;
  } catch {
    return {};
  }
}

function mapProductRow(row: any) {
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    description: row.description,
    price_rwf: Number(row.price_rwf),
    category_id: row.category_id,
    category_name: row.category_name || 'Uncategorized',
    sizes: parseJsonArray(row.sizes),
    colors: parseJsonArray(row.colors),
    stock_qty: Number(row.stock_qty),
    low_stock_threshold: Number(row.low_stock_threshold),
    image_url: row.image_url || '',
    is_trending: Boolean(row.is_trending),
    is_new_arrival: Boolean(row.is_new_arrival),
    is_active: Boolean(row.is_active),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function mapCustomOrderRow(row: any) {
  return {
    id: row.id,
    request_number: row.request_number,
    customer_name: row.customer_name,
    email: row.email,
    phone: row.phone,
    garment_type: row.garment_type,
    description: row.description,
    measurements: parseJsonObject(row.measurements_json),
    budget_rwf: Number(row.budget_rwf || 0),
    inspiration_image_url: row.inspiration_image_url || '',
    preferred_date: row.preferred_date || '',
    status: row.status,
    admin_notes: row.admin_notes || '',
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

// ---------------------------------------------------------------------------
// PUBLIC STOREFRONT ENDPOINTS (Preserved NJ STORE e-commerce integration)
// ---------------------------------------------------------------------------

app.get('/api/store/categories', (_req, res) => {
  const rows = db.prepare('SELECT id, name, slug, description FROM categories ORDER BY name ASC').all();
  res.json({ categories: rows });
});

app.get('/api/store/products', (req, res) => {
  const search = String(req.query.search || '').trim();
  const category = String(req.query.category || '').trim();
  const filter = String(req.query.filter || '').trim();

  const clauses: string[] = ['p.is_active = 1'];
  const params: any[] = [];

  if (search) {
    clauses.push('(p.name LIKE ? OR p.description LIKE ? OR p.sku LIKE ?)');
    const q = `%${search}%`;
    params.push(q, q, q);
  }
  if (category && category !== 'all') {
    clauses.push('c.slug = ?');
    params.push(category);
  }
  if (filter === 'trending') {
    clauses.push('p.is_trending = 1');
  } else if (filter === 'new') {
    clauses.push('p.is_new_arrival = 1');
  }

  const rows = db
    .prepare(
      `SELECT p.*, c.name as category_name
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY p.is_trending DESC, p.created_at DESC`
    )
    .all(...params);

  const momoNumber = sanitizePhoneForWhatsApp(process.env.STORE_MOMO_NUMBER || '0793103336') || '0793103336';
  res.json({
    products: rows.map(mapProductRow),
    whatsappNumber: sanitizePhoneForWhatsApp(process.env.STORE_WHATSAPP_NUMBER || '250793103336'),
    momoNumber,
    momoAccountName: 'NJ STORE',
  });
});

app.get('/api/store/payment-config', (_req, res) => {
  const momoNumber = sanitizePhoneForWhatsApp(process.env.STORE_MOMO_NUMBER || '0793103336') || '0793103336';
  res.json({
    momoNumber,
    momoAccountName: 'NJ STORE',
    momoProvider: 'MTN Mobile Money Rwanda',
  });
});

app.post('/api/store/orders', publicSubmitLimiter, (req, res) => {
  try {
    const {
      fullName,
      email,
      phone,
      city,
      address,
      paymentMethod,
      notes,
      items,
      momoPayerPhone,
      momoReference,
    } = req.body || {};

    if (!fullName || String(fullName).trim().length < 2) {
      return res.status(400).json({ error: 'Please provide your full name.' });
    }
    if (!email || !isValidEmail(String(email))) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    if (!phone || String(phone).replace(/\D/g, '').length < 8) {
      return res.status(400).json({ error: 'Please provide a valid phone number.' });
    }
    if (!address || String(address).trim().length < 4) {
      return res.status(400).json({ error: 'Please provide a delivery address.' });
    }
    if (!Array.isArray(items) || items.length === 0 || items.length > 30) {
      return res.status(400).json({ error: 'Your bag is empty.' });
    }

    const allowedPayments = [
      'Mobile Money (MTN MoMo)',
      'Airtel Money',
      'Visa / Mastercard',
      'Bank Transfer',
      'Cash on Delivery',
    ];
    const cleanPayment = allowedPayments.includes(paymentMethod)
      ? paymentMethod
      : 'Mobile Money (MTN MoMo)';

    const createOrderTx = db.transaction(() => {
      const cleanEmail = String(email).trim().toLowerCase();
      let customer = db
        .prepare('SELECT id FROM customers WHERE email = ?')
        .get(cleanEmail) as { id: number } | undefined;

      if (!customer) {
        const custRes = db
          .prepare(
            `INSERT INTO customers (full_name, email, phone, city, address)
             VALUES (?, ?, ?, ?, ?)`
          )
          .run(
            String(fullName).trim().slice(0, 120),
            cleanEmail,
            String(phone).trim().slice(0, 40),
            String(city || 'Kigali').trim().slice(0, 60),
            String(address).trim().slice(0, 240)
          );
        customer = { id: Number(custRes.lastInsertRowid) };
      } else {
        db.prepare(
          `UPDATE customers SET full_name = ?, phone = ?, city = ?, address = ? WHERE id = ?`
        ).run(
          String(fullName).trim().slice(0, 120),
          String(phone).trim().slice(0, 40),
          String(city || 'Kigali').trim().slice(0, 60),
          String(address).trim().slice(0, 240),
          customer.id
        );
      }

      let serverTotal = 0;
      const verifiedItems: Array<{
        productId: number;
        productName: string;
        unitPrice: number;
        quantity: number;
        size: string;
        color: string;
        subtotal: number;
      }> = [];

      for (const rawItem of items) {
        const productId = Number(rawItem.productId);
        const qty = Math.floor(Number(rawItem.quantity));
        if (!Number.isInteger(productId) || productId <= 0 || !Number.isInteger(qty) || qty < 1 || qty > 50) {
          throw new Error('Invalid item quantity in order.');
        }

        const prod = db
          .prepare('SELECT id, name, price_rwf, stock_qty FROM products WHERE id = ? AND is_active = 1')
          .get(productId) as
          | { id: number; name: string; price_rwf: number; stock_qty: number }
          | undefined;

        if (!prod) {
          throw new Error('One of the selected items is no longer available.');
        }
        if (prod.stock_qty < qty) {
          throw new Error(`Insufficient stock for ${prod.name}. Only ${prod.stock_qty} left.`);
        }

        const subtotal = prod.price_rwf * qty;
        serverTotal += subtotal;
        verifiedItems.push({
          productId: prod.id,
          productName: prod.name,
          unitPrice: prod.price_rwf,
          quantity: qty,
          size: String(rawItem.size || 'M').slice(0, 30),
          color: String(rawItem.color || 'Obsidian Black').slice(0, 40),
          subtotal,
        });

        db.prepare(
          `UPDATE products SET stock_qty = stock_qty - ?, updated_at = datetime('now') WHERE id = ?`
        ).run(qty, prod.id);
      }

      const year = new Date().getUTCFullYear();
      const randSuffix = crypto.randomInt(1000, 9999);
      const orderNumber = `NJ-${year}-${randSuffix}`;

      const cleanPayerPhone = String(momoPayerPhone || '').trim().slice(0, 30);
      const cleanMomoRef = String(momoReference || '')
        .trim()
        .replace(/[^a-zA-Z0-9\-_ ]/g, '')
        .slice(0, 64);

      if (cleanMomoRef && cleanMomoRef.length < 4) {
        throw new Error('Mobile Money transaction ID must be at least 4 characters.');
      }

      const initialPaymentStatus =
        cleanPayment === 'Mobile Money (MTN MoMo)' && cleanMomoRef
          ? 'Awaiting verification'
          : 'Unpaid';

      const orderRes = db
        .prepare(
          `INSERT INTO orders (
             order_number, customer_id, status, payment_method, payment_status,
             momo_payer_phone, momo_reference, shipping_address, notes, total_rwf
           ) VALUES (?, ?, 'Pending', ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          orderNumber,
          customer.id,
          cleanPayment,
          initialPaymentStatus,
          cleanPayerPhone,
          cleanMomoRef,
          `${String(address).trim().slice(0, 200)}, ${String(city || 'Kigali').trim().slice(0, 60)}`,
          String(notes || '').trim().slice(0, 500),
          serverTotal
        );

      const orderId = Number(orderRes.lastInsertRowid);
      const insertItemStmt = db.prepare(
        `INSERT INTO order_items (
           order_id, product_id, product_name, unit_price_rwf, quantity, size, color, subtotal_rwf
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const it of verifiedItems) {
        insertItemStmt.run(
          orderId,
          it.productId,
          it.productName,
          it.unitPrice,
          it.quantity,
          it.size,
          it.color,
          it.subtotal
        );
      }

      return {
        orderNumber,
        totalRwf: serverTotal,
        paymentMethod: cleanPayment,
        paymentStatus: initialPaymentStatus,
      };
    });

    const result = createOrderTx();
    const momoNumber = sanitizePhoneForWhatsApp(process.env.STORE_MOMO_NUMBER || '0793103336') || '0793103336';
    res.status(201).json({
      message: 'Order placed successfully',
      orderNumber: result.orderNumber,
      totalRwf: result.totalRwf,
      paymentMethod: result.paymentMethod,
      paymentStatus: result.paymentStatus,
      momoNumber,
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Unable to place order.' });
  }
});

// Public Mobile Money proof submission (strictly sets 'Awaiting verification', never 'Paid')
app.post('/api/store/orders/:orderNumber/momo-proof', publicSubmitLimiter, (req, res) => {
  const orderNumber = String(req.params.orderNumber || '').trim().toUpperCase();
  if (!/^NJ-\d{4}-\d{4,6}$/.test(orderNumber)) {
    return res.status(400).json({ error: 'Invalid order reference.' });
  }

  const payerPhone = String(req.body?.momoPayerPhone || '').trim();
  const digits = payerPhone.replace(/\D/g, '');
  if (digits.length < 9 || digits.length > 15) {
    return res.status(400).json({ error: 'Please enter the valid Mobile Money number you paid from.' });
  }

  const reference = String(req.body?.momoReference || '')
    .trim()
    .replace(/[^a-zA-Z0-9\-_ ]/g, '')
    .slice(0, 64);
  if (reference.length < 4) {
    return res.status(400).json({ error: 'Please enter your MTN MoMo transaction ID or reference (min 4 characters).' });
  }

  const order = db
    .prepare('SELECT id, payment_status FROM orders WHERE order_number = ?')
    .get(orderNumber) as { id: number; payment_status: string } | undefined;

  if (!order) {
    return res.status(404).json({ error: 'Order not found.' });
  }
  if (order.payment_status === 'Paid') {
    return res.status(400).json({ error: 'This order is already verified as paid.' });
  }

  db.prepare(
    `UPDATE orders
     SET payment_method = 'Mobile Money (MTN MoMo)',
         payment_status = 'Awaiting verification',
         momo_payer_phone = ?,
         momo_reference = ?,
         updated_at = datetime('now')
     WHERE id = ?`
  ).run(payerPhone.slice(0, 30), reference, order.id);

  res.json({
    ok: true,
    paymentStatus: 'Awaiting verification',
    message: 'Payment confirmation submitted. Our team will verify your Mobile Money transfer shortly.',
  });
});

app.post(
  '/api/store/custom-orders',
  publicSubmitLimiter,
  uploadCustomImage.single('inspirationImage'),
  (req, res) => {
    try {
      const { customerName, email, phone, garmentType, description, budgetRwf, preferredDate, measurements } =
        req.body || {};

      if (!customerName || String(customerName).trim().length < 2) {
        return res.status(400).json({ error: 'Customer name is required.' });
      }
      if (!email || !isValidEmail(String(email))) {
        return res.status(400).json({ error: 'Valid email address is required.' });
      }
      if (!phone || String(phone).replace(/\D/g, '').length < 8) {
        return res.status(400).json({ error: 'Valid phone or WhatsApp number is required.' });
      }
      if (!garmentType || String(garmentType).trim().length < 2) {
        return res.status(400).json({ error: 'Please specify the garment type.' });
      }
      if (!description || String(description).trim().length < 10) {
        return res.status(400).json({ error: 'Please describe your custom piece in at least 10 characters.' });
      }

      let imageUrl = '';
      if (req.file) {
        const finalized = finalizeValidatedUpload(req.file, CUSTOM_UPLOADS_DIR, '/uploads/custom');
        imageUrl = finalized.url;
      }

      let cleanMeasurements = '{}';
      if (typeof measurements === 'string' && measurements.trim()) {
        cleanMeasurements = JSON.stringify(parseJsonObject(measurements));
      } else if (measurements && typeof measurements === 'object') {
        cleanMeasurements = JSON.stringify(parseJsonObject(JSON.stringify(measurements)));
      }

      const year = new Date().getUTCFullYear();
      const reqNum = `CST-${year}-${crypto.randomInt(100, 999)}`;
      const parsedBudget = Math.max(0, Math.round(Number(budgetRwf) || 0));

      db.prepare(
        `INSERT INTO custom_orders (
           request_number, customer_name, email, phone, garment_type, description,
           measurements_json, budget_rwf, inspiration_image_url, preferred_date, status
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending')`
      ).run(
        reqNum,
        String(customerName).trim().slice(0, 120),
        String(email).trim().toLowerCase().slice(0, 180),
        String(phone).trim().slice(0, 40),
        String(garmentType).trim().slice(0, 120),
        String(description).trim().slice(0, 1500),
        cleanMeasurements,
        parsedBudget,
        imageUrl,
        String(preferredDate || '').trim().slice(0, 30)
      );

      res.status(201).json({
        message: 'Custom clothing request submitted.',
        requestNumber: reqNum,
      });
    } catch (err: any) {
      if (req.file && fs.existsSync(req.file.path)) {
        try {
          fs.unlinkSync(req.file.path);
        } catch {
          // ignore
        }
      }
      res.status(400).json({ error: err?.message || 'Unable to submit custom request.' });
    }
  }
);

app.post('/api/store/newsletter', publicSubmitLimiter, (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const fullName = String(req.body?.fullName || '').trim().slice(0, 120);
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }

  const existing = db
    .prepare('SELECT id, status FROM newsletter_subscribers WHERE email = ?')
    .get(email) as { id: number; status: string } | undefined;

  if (existing) {
    db.prepare(`UPDATE newsletter_subscribers SET status = 'Active' WHERE id = ?`).run(existing.id);
    return res.json({ message: 'You are subscribed to NJ STORE updates.' });
  }

  db.prepare(
    `INSERT INTO newsletter_subscribers (email, full_name, source, status)
     VALUES (?, ?, 'Storefront Footer', 'Active')`
  ).run(email, fullName);

  res.status(201).json({ message: 'Thank you for joining the NJ STORE private list.' });
});

// ---------------------------------------------------------------------------
// ADMIN AUTHENTICATION ROUTES
// ---------------------------------------------------------------------------

app.get('/api/admin/auth/status', (req, res) => {
  const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
  const envManaged = isEnvAdminConfigured();
  const setupRequired = !envManaged && getAdminCount() === 0;

  if (typeof rawToken === 'string' && rawToken.length >= 32) {
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const row = db
      .prepare(
        `SELECT s.csrf_token, a.id, a.name, a.email, a.role, a.avatar_initials
         FROM admin_sessions s
         JOIN admins a ON a.id = s.admin_id
         WHERE s.token_hash = ? AND s.expires_at > datetime('now')`
      )
      .get(tokenHash) as any;

    if (row) {
      return res.json({
        authenticated: true,
        setupRequired: false,
        envManaged,
        admin: {
          id: row.id,
          name: row.name,
          email: row.email,
          role: row.role,
          avatar_initials: row.avatar_initials,
        },
        csrfToken: row.csrf_token,
      });
    }
  }

  res.json({
    authenticated: false,
    setupRequired,
    envManaged,
    admin: null,
    csrfToken: null,
  });
});

app.post('/api/admin/auth/setup', authLimiter, (req, res) => {
  if (!verifyOrigin(req)) {
    return res.status(403).json({ error: 'Cross-origin request rejected.' });
  }
  if (isEnvAdminConfigured()) {
    return res.status(403).json({ error: 'Administrator credentials are managed via environment secrets.' });
  }

  const name = String(req.body?.name || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (name.length < 2 || name.length > 80) {
    return res.status(400).json({ error: 'Please enter your full name (2–80 characters).' });
  }
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'Please enter a valid administrator email.' });
  }
  if (password.length < 10) {
    return res.status(400).json({ error: 'Password must be at least 10 characters long.' });
  }

  try {
    const hash = bcrypt.hashSync(password, 12);
    const initials = computeInitials(name);

    const setupTx = db.transaction(() => {
      const count = getAdminCount();
      if (count > 0) {
        throw new Error('ALREADY_CLAIMED');
      }
      const insertRes = db
        .prepare(
          `INSERT INTO admins (name, email, password_hash, role, avatar_initials)
           VALUES (?, ?, ?, 'owner', ?)`
        )
        .run(name, email, hash, initials);
      return Number(insertRes.lastInsertRowid);
    });

    const adminId = setupTx();
    const { csrfToken } = createSession(adminId, req, res);

    res.status(201).json({
      authenticated: true,
      admin: { id: adminId, name, email, role: 'owner', avatar_initials: initials },
      csrfToken,
    });
  } catch (err: any) {
    if (err?.message === 'ALREADY_CLAIMED') {
      return res.status(409).json({ error: 'An administrator account has already been configured. Please sign in.' });
    }
    res.status(500).json({ error: 'Unable to complete initial setup.' });
  }
});

app.post('/api/admin/auth/login', authLimiter, (req, res) => {
  if (!verifyOrigin(req)) {
    return res.status(403).json({ error: 'Cross-origin request rejected.' });
  }

  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const admin = db
    .prepare(
      `SELECT id, name, email, password_hash, role, avatar_initials
       FROM admins WHERE email = ?`
    )
    .get(email) as
    | { id: number; name: string; email: string; password_hash: string; role: string; avatar_initials: string }
    | undefined;

  if (!admin || !bcrypt.compareSync(password, admin.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  const { csrfToken } = createSession(admin.id, req, res);
  res.json({
    authenticated: true,
    admin: {
      id: admin.id,
      name: admin.name,
      email: admin.email,
      role: admin.role,
      avatar_initials: admin.avatar_initials,
    },
    csrfToken,
  });
});

app.post('/api/admin/auth/logout', (req, res) => {
  if (!verifyOrigin(req)) {
    return res.status(403).json({ error: 'Cross-origin request rejected.' });
  }
  destroySession(req, res);
  res.json({ ok: true });
});

// Protect EVERY remaining /api/admin/* route with server-side session auth + CSRF check
app.use('/api/admin', requireAdminAuth, requireCsrf);

// ---------------------------------------------------------------------------
// 1. OVERVIEW & ANALYTICS
// ---------------------------------------------------------------------------

app.get('/api/admin/overview', (_req, res) => {
  const revenueRow = db
    .prepare(`SELECT COALESCE(SUM(total_rwf), 0) as rev FROM orders WHERE status != 'Cancelled'`)
    .get() as { rev: number };
  const totalOrdersRow = db.prepare(`SELECT COUNT(*) as c FROM orders`).get() as { c: number };
  const pendingOrdersRow = db
    .prepare(`SELECT COUNT(*) as c FROM orders WHERE status = 'Pending'`)
    .get() as { c: number };
  const completedOrdersRow = db
    .prepare(`SELECT COUNT(*) as c FROM orders WHERE status = 'Delivered'`)
    .get() as { c: number };
  const totalCustomersRow = db.prepare(`SELECT COUNT(*) as c FROM customers`).get() as { c: number };
  const totalProductsRow = db.prepare(`SELECT COUNT(*) as c FROM products`).get() as { c: number };
  const lowStockRow = db
    .prepare(`SELECT COUNT(*) as c FROM products WHERE stock_qty > 0 AND stock_qty <= low_stock_threshold`)
    .get() as { c: number };
  const outOfStockRow = db
    .prepare(`SELECT COUNT(*) as c FROM products WHERE stock_qty = 0`)
    .get() as { c: number };
  const pendingCustomRow = db
    .prepare(`SELECT COUNT(*) as c FROM custom_orders WHERE status = 'Pending'`)
    .get() as { c: number };
  const activeSubsRow = db
    .prepare(`SELECT COUNT(*) as c FROM newsletter_subscribers WHERE status = 'Active'`)
    .get() as { c: number };

  // Daily sales (last 14 days, including zero-sale days so the chart is accurate)
  const dailyRows = db
    .prepare(
      `SELECT strftime('%Y-%m-%d', created_at) as day,
              COALESCE(SUM(CASE WHEN status != 'Cancelled' THEN total_rwf ELSE 0 END), 0) as revenue,
              COUNT(*) as orders
       FROM orders
       WHERE created_at >= datetime('now', '-13 days')
       GROUP BY day
       ORDER BY day ASC`
    )
    .all() as Array<{ day: string; revenue: number; orders: number }>;
  const dailyMap = new Map(dailyRows.map((r) => [r.day, r]));
  const dailySales = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - i);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
    const entry = dailyMap.get(key);
    dailySales.push({
      date: key,
      label,
      revenue: entry ? Number(entry.revenue) : 0,
      orders: entry ? Number(entry.orders) : 0,
    });
  }

  // Monthly revenue (last 12 months)
  const monthlyRows = db
    .prepare(
      `SELECT strftime('%Y-%m', created_at) as ym,
              COALESCE(SUM(CASE WHEN status != 'Cancelled' THEN total_rwf ELSE 0 END), 0) as revenue,
              COUNT(*) as orders
       FROM orders
       WHERE created_at >= datetime('now', '-11 months', 'start of month')
       GROUP BY ym
       ORDER BY ym ASC`
    )
    .all() as Array<{ ym: string; revenue: number; orders: number }>;
  const monthlyMap = new Map(monthlyRows.map((r) => [r.ym, r]));
  const monthlyRevenue = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() - i);
    const key = d.toISOString().slice(0, 7);
    const label = d.toLocaleDateString('en-GB', { month: 'short', year: '2-digit' });
    const entry = monthlyMap.get(key);
    monthlyRevenue.push({
      month: key,
      label,
      revenue: entry ? Number(entry.revenue) : 0,
      orders: entry ? Number(entry.orders) : 0,
    });
  }

  // Order status breakdown
  const statusRows = db
    .prepare(`SELECT status, COUNT(*) as count FROM orders GROUP BY status`)
    .all() as Array<{ status: string; count: number }>;
  const statusMap = new Map(statusRows.map((r) => [r.status, Number(r.count)]));
  const orderStats = ORDER_STATUSES.map((status) => ({
    status,
    count: statusMap.get(status) || 0,
  }));

  // Best-selling products
  const bestSellingProducts = db
    .prepare(
      `SELECT oi.product_id, oi.product_name,
              SUM(oi.quantity) as units_sold,
              SUM(oi.subtotal_rwf) as revenue_rwf
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE o.status != 'Cancelled'
       GROUP BY oi.product_id, oi.product_name
       ORDER BY units_sold DESC, revenue_rwf DESC
       LIMIT 6`
    )
    .all()
    .map((r: any) => ({
      product_id: r.product_id,
      product_name: r.product_name,
      units_sold: Number(r.units_sold),
      revenue_rwf: Number(r.revenue_rwf),
    }));

  // Recent orders
  const recentOrders = db
    .prepare(
      `SELECT o.*, c.full_name as customer_name, c.email as customer_email, c.phone as customer_phone,
              (SELECT COALESCE(SUM(quantity), 0) FROM order_items WHERE order_id = o.id) as item_count
       FROM orders o
       JOIN customers c ON c.id = o.customer_id
       ORDER BY o.created_at DESC
       LIMIT 6`
    )
    .all();

  // Real notifications derived strictly from SQLite records
  const notifications: Array<{
    id: string;
    type: 'order' | 'stock' | 'custom';
    title: string;
    detail: string;
    tab: string;
  }> = [];

  const momoVerifyList = db
    .prepare(
      `SELECT o.id, o.order_number, o.total_rwf, o.momo_reference, c.full_name
       FROM orders o JOIN customers c ON c.id = o.customer_id
       WHERE o.payment_status = 'Awaiting verification' ORDER BY o.updated_at DESC LIMIT 3`
    )
    .all() as any[];
  for (const o of momoVerifyList) {
    notifications.push({
      id: `momo-${o.id}`,
      type: 'order',
      title: `Verify MoMo payment: ${o.order_number}`,
      detail: `${o.full_name} · Ref ${o.momo_reference || 'submitted'} · RWF ${Number(o.total_rwf).toLocaleString('en-US')}`,
      tab: 'orders',
    });
  }

  const pendingOrdersList = db
    .prepare(
      `SELECT o.id, o.order_number, o.total_rwf, c.full_name
       FROM orders o JOIN customers c ON c.id = o.customer_id
       WHERE o.status = 'Pending' AND o.payment_status != 'Awaiting verification' ORDER BY o.created_at DESC LIMIT 3`
    )
    .all() as any[];
  for (const o of pendingOrdersList) {
    notifications.push({
      id: `order-${o.id}`,
      type: 'order',
      title: `Order ${o.order_number} awaiting review`,
      detail: `${o.full_name} · RWF ${Number(o.total_rwf).toLocaleString('en-US')}`,
      tab: 'orders',
    });
  }

  const lowStockList = db
    .prepare(
      `SELECT id, name, stock_qty, low_stock_threshold
       FROM products WHERE stock_qty <= low_stock_threshold ORDER BY stock_qty ASC LIMIT 4`
    )
    .all() as any[];
  for (const p of lowStockList) {
    notifications.push({
      id: `stock-${p.id}`,
      type: 'stock',
      title: p.stock_qty === 0 ? `Out of stock: ${p.name}` : `Low stock: ${p.name}`,
      detail: `${p.stock_qty} unit${p.stock_qty === 1 ? '' : 's'} remaining (threshold ${p.low_stock_threshold})`,
      tab: 'inventory',
    });
  }

  const customList = db
    .prepare(
      `SELECT id, request_number, customer_name, garment_type
       FROM custom_orders WHERE status = 'Pending' ORDER BY created_at DESC LIMIT 3`
    )
    .all() as any[];
  for (const co of customList) {
    notifications.push({
      id: `custom-${co.id}`,
      type: 'custom',
      title: `Custom request ${co.request_number}`,
      detail: `${co.customer_name} · ${co.garment_type}`,
      tab: 'custom-orders',
    });
  }

  res.json({
    stats: {
      totalRevenueRwf: Number(revenueRow.rev),
      totalOrders: Number(totalOrdersRow.c),
      pendingOrders: Number(pendingOrdersRow.c),
      completedOrders: Number(completedOrdersRow.c),
      totalCustomers: Number(totalCustomersRow.c),
      totalProducts: Number(totalProductsRow.c),
      lowStockProducts: Number(lowStockRow.c),
      outOfStockProducts: Number(outOfStockRow.c),
      pendingCustomOrders: Number(pendingCustomRow.c),
      activeSubscribers: Number(activeSubsRow.c),
    },
    dailySales,
    monthlyRevenue,
    orderStats,
    bestSellingProducts,
    recentOrders,
    notifications,
  });
});

// Cross-entity global admin search
app.get('/api/admin/search', (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) {
    return res.json({ products: [], orders: [], customers: [], customOrders: [] });
  }
  const like = `%${q}%`;
  const products = db
    .prepare(
      `SELECT id, name, sku, price_rwf, stock_qty FROM products
       WHERE name LIKE ? OR sku LIKE ? LIMIT 5`
    )
    .all(like, like);
  const orders = db
    .prepare(
      `SELECT o.id, o.order_number, o.status, o.total_rwf, c.full_name as customer_name
       FROM orders o JOIN customers c ON c.id = o.customer_id
       WHERE o.order_number LIKE ? OR c.full_name LIKE ? OR c.email LIKE ?
       LIMIT 5`
    )
    .all(like, like, like);
  const customers = db
    .prepare(
      `SELECT id, full_name, email, phone FROM customers
       WHERE full_name LIKE ? OR email LIKE ? OR phone LIKE ? LIMIT 5`
    )
    .all(like, like, like);
  const customOrders = db
    .prepare(
      `SELECT id, request_number, customer_name, garment_type, status FROM custom_orders
       WHERE request_number LIKE ? OR customer_name LIKE ? OR garment_type LIKE ? LIMIT 5`
    )
    .all(like, like, like);

  res.json({ products, orders, customers, customOrders });
});

// ---------------------------------------------------------------------------
// 2. CATEGORIES & PRODUCTS
// ---------------------------------------------------------------------------

app.get('/api/admin/categories', (_req, res) => {
  const rows = db.prepare('SELECT id, name, slug, description FROM categories ORDER BY name ASC').all();
  res.json({ categories: rows });
});

app.post('/api/admin/categories', (req, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 60);
  const description = String(req.body?.description || '').trim().slice(0, 200);
  if (name.length < 2) {
    return res.status(400).json({ error: 'Category name must be at least 2 characters.' });
  }
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  try {
    const info = db
      .prepare('INSERT INTO categories (name, slug, description) VALUES (?, ?, ?)')
      .run(name, slug, description);
    res.status(201).json({
      category: { id: Number(info.lastInsertRowid), name, slug, description },
    });
  } catch {
    res.status(409).json({ error: 'That category already exists.' });
  }
});

app.get('/api/admin/products', (req, res) => {
  const search = String(req.query.search || '').trim();
  const categoryId = req.query.categoryId ? Number(req.query.categoryId) : null;
  const clauses: string[] = [];
  const params: any[] = [];

  if (search) {
    clauses.push('(p.name LIKE ? OR p.sku LIKE ? OR p.description LIKE ?)');
    const q = `%${search}%`;
    params.push(q, q, q);
  }
  if (categoryId && Number.isInteger(categoryId)) {
    clauses.push('p.category_id = ?');
    params.push(categoryId);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT p.*, c.name as category_name
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       ${where}
       ORDER BY p.created_at DESC`
    )
    .all(...params);

  res.json({ products: rows.map(mapProductRow) });
});

app.post('/api/admin/uploads/product', uploadProductImage.single('image'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No image file provided.' });
  }
  try {
    const result = finalizeValidatedUpload(req.file, PRODUCT_UPLOADS_DIR, '/uploads/products');
    res.status(201).json({ url: result.url });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Image upload failed.' });
  }
});

app.post('/api/admin/products', (req, res) => {
  try {
    const body = req.body || {};
    const name = String(body.name || '').trim().slice(0, 140);
    const description = String(body.description || '').trim().slice(0, 2000);
    const priceRwf = Math.round(Number(body.price_rwf));
    const stockQty = Math.floor(Number(body.stock_qty ?? 0));
    const threshold = Math.floor(Number(body.low_stock_threshold ?? 5));
    const categoryId = body.category_id ? Number(body.category_id) : null;
    const skuRaw = String(body.sku || '').trim().toUpperCase();
    const sku = skuRaw || `NJ-${crypto.randomInt(100, 999)}-${Date.now().toString().slice(-4)}`;
    const imageUrl = String(body.image_url || '').trim();

    if (name.length < 2) return res.status(400).json({ error: 'Product name is required.' });
    if (!Number.isFinite(priceRwf) || priceRwf < 0) return res.status(400).json({ error: 'Valid RWF price is required.' });
    if (!Number.isInteger(stockQty) || stockQty < 0) return res.status(400).json({ error: 'Valid stock quantity is required.' });
    if (!Number.isInteger(threshold) || threshold < 0) return res.status(400).json({ error: 'Valid low-stock threshold is required.' });
    if (!isSafeImageUrl(imageUrl)) return res.status(400).json({ error: 'Invalid image URL.' });

    const sizes = Array.isArray(body.sizes)
      ? body.sizes.map((s: any) => String(s).trim()).filter(Boolean).slice(0, 20)
      : [];
    const colors = Array.isArray(body.colors)
      ? body.colors.map((c: any) => String(c).trim()).filter(Boolean).slice(0, 20)
      : [];

    const info = db
      .prepare(
        `INSERT INTO products (
           sku, name, description, price_rwf, category_id, sizes, colors,
           stock_qty, low_stock_threshold, image_url, is_trending, is_new_arrival, is_active
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        sku,
        name,
        description,
        priceRwf,
        categoryId && Number.isInteger(categoryId) ? categoryId : null,
        JSON.stringify(sizes),
        JSON.stringify(colors),
        stockQty,
        threshold,
        imageUrl,
        body.is_trending ? 1 : 0,
        body.is_new_arrival ? 1 : 0,
        body.is_active === false ? 0 : 1
      );

    const created = db
      .prepare(
        `SELECT p.*, c.name as category_name FROM products p
         LEFT JOIN categories c ON c.id = p.category_id WHERE p.id = ?`
      )
      .get(Number(info.lastInsertRowid));

    res.status(201).json({ product: mapProductRow(created) });
  } catch (err: any) {
    if (String(err?.message || '').includes('UNIQUE')) {
      return res.status(409).json({ error: 'A product with that SKU already exists.' });
    }
    res.status(400).json({ error: 'Unable to create product.' });
  }
});

app.put('/api/admin/products/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid product ID.' });

  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as any;
  if (!existing) return res.status(404).json({ error: 'Product not found.' });

  try {
    const body = req.body || {};
    const name = String(body.name ?? existing.name).trim().slice(0, 140);
    const sku = String(body.sku ?? existing.sku).trim().toUpperCase().slice(0, 50);
    const description = String(body.description ?? existing.description).trim().slice(0, 2000);
    const priceRwf = Math.round(Number(body.price_rwf ?? existing.price_rwf));
    const stockQty = Math.floor(Number(body.stock_qty ?? existing.stock_qty));
    const threshold = Math.floor(Number(body.low_stock_threshold ?? existing.low_stock_threshold));
    const categoryId = body.category_id !== undefined ? (body.category_id ? Number(body.category_id) : null) : existing.category_id;
    const imageUrl = String(body.image_url ?? existing.image_url).trim();

    if (name.length < 2) return res.status(400).json({ error: 'Product name is required.' });
    if (!Number.isFinite(priceRwf) || priceRwf < 0) return res.status(400).json({ error: 'Valid RWF price is required.' });
    if (!Number.isInteger(stockQty) || stockQty < 0) return res.status(400).json({ error: 'Valid stock quantity is required.' });
    if (!isSafeImageUrl(imageUrl)) return res.status(400).json({ error: 'Invalid image URL.' });

    const sizes = Array.isArray(body.sizes)
      ? body.sizes.map((s: any) => String(s).trim()).filter(Boolean).slice(0, 20)
      : parseJsonArray(existing.sizes);
    const colors = Array.isArray(body.colors)
      ? body.colors.map((c: any) => String(c).trim()).filter(Boolean).slice(0, 20)
      : parseJsonArray(existing.colors);

    db.prepare(
      `UPDATE products SET
         sku = ?, name = ?, description = ?, price_rwf = ?, category_id = ?,
         sizes = ?, colors = ?, stock_qty = ?, low_stock_threshold = ?, image_url = ?,
         is_trending = ?, is_new_arrival = ?, is_active = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      sku,
      name,
      description,
      priceRwf,
      categoryId,
      JSON.stringify(sizes),
      JSON.stringify(colors),
      stockQty,
      threshold,
      imageUrl,
      body.is_trending !== undefined ? (body.is_trending ? 1 : 0) : existing.is_trending,
      body.is_new_arrival !== undefined ? (body.is_new_arrival ? 1 : 0) : existing.is_new_arrival,
      body.is_active !== undefined ? (body.is_active ? 1 : 0) : existing.is_active,
      id
    );

    if (existing.image_url && existing.image_url !== imageUrl) {
      safeDeleteUpload(existing.image_url, PRODUCT_UPLOADS_DIR);
    }

    const updated = db
      .prepare(
        `SELECT p.*, c.name as category_name FROM products p
         LEFT JOIN categories c ON c.id = p.category_id WHERE p.id = ?`
      )
      .get(id);

    res.json({ product: mapProductRow(updated) });
  } catch (err: any) {
    if (String(err?.message || '').includes('UNIQUE')) {
      return res.status(409).json({ error: 'Another product already uses that SKU.' });
    }
    res.status(400).json({ error: 'Unable to update product.' });
  }
});

app.patch('/api/admin/products/:id/stock', (req, res) => {
  const id = Number(req.params.id);
  const stockQty = Math.floor(Number(req.body?.stock_qty));
  const threshold = req.body?.low_stock_threshold !== undefined ? Math.floor(Number(req.body.low_stock_threshold)) : undefined;

  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid product ID.' });
  if (!Number.isInteger(stockQty) || stockQty < 0 || stockQty > 100000) {
    return res.status(400).json({ error: 'Stock quantity must be a non-negative integer.' });
  }

  const existing = db.prepare('SELECT id, low_stock_threshold FROM products WHERE id = ?').get(id) as any;
  if (!existing) return res.status(404).json({ error: 'Product not found.' });

  const nextThreshold =
    threshold !== undefined && Number.isInteger(threshold) && threshold >= 0
      ? threshold
      : existing.low_stock_threshold;

  db.prepare(
    `UPDATE products SET stock_qty = ?, low_stock_threshold = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(stockQty, nextThreshold, id);

  const updated = db
    .prepare(
      `SELECT p.*, c.name as category_name FROM products p
       LEFT JOIN categories c ON c.id = p.category_id WHERE p.id = ?`
    )
    .get(id);

  res.json({ product: mapProductRow(updated) });
});

app.delete('/api/admin/products/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid product ID.' });

  const existing = db.prepare('SELECT image_url FROM products WHERE id = ?').get(id) as any;
  if (!existing) return res.status(404).json({ error: 'Product not found.' });

  db.prepare('DELETE FROM products WHERE id = ?').run(id);
  safeDeleteUpload(existing.image_url, PRODUCT_UPLOADS_DIR);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// 3. ORDER MANAGEMENT
// ---------------------------------------------------------------------------

app.get('/api/admin/orders', (req, res) => {
  const search = String(req.query.search || '').trim();
  const status = String(req.query.status || '').trim();

  const clauses: string[] = [];
  const params: any[] = [];

  if (search) {
    clauses.push('(o.order_number LIKE ? OR c.full_name LIKE ? OR c.email LIKE ? OR c.phone LIKE ?)');
    const q = `%${search}%`;
    params.push(q, q, q, q);
  }
  if (status && status !== 'All' && ORDER_STATUSES.includes(status as any)) {
    clauses.push('o.status = ?');
    params.push(status);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const orders = db
    .prepare(
      `SELECT o.*, c.full_name as customer_name, c.email as customer_email, c.phone as customer_phone,
              (SELECT COALESCE(SUM(quantity), 0) FROM order_items WHERE order_id = o.id) as item_count
       FROM orders o
       JOIN customers c ON c.id = o.customer_id
       ${where}
       ORDER BY o.created_at DESC`
    )
    .all(...params);

  res.json({ orders });
});

app.get('/api/admin/orders/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid order ID.' });

  const order = db
    .prepare(
      `SELECT o.*, c.full_name as customer_name, c.email as customer_email, c.phone as customer_phone,
              (SELECT COALESCE(SUM(quantity), 0) FROM order_items WHERE order_id = o.id) as item_count
       FROM orders o
       JOIN customers c ON c.id = o.customer_id
       WHERE o.id = ?`
    )
    .get(id);

  if (!order) return res.status(404).json({ error: 'Order not found.' });

  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC').all(id);
  res.json({ order: { ...(order as any), items } });
});

app.patch('/api/admin/orders/:id/status', (req, res) => {
  const id = Number(req.params.id);
  const status = String(req.body?.status || '').trim();
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid order ID.' });
  if (!ORDER_STATUSES.includes(status as any)) {
    return res.status(400).json({ error: 'Invalid order status.' });
  }

  const existing = db.prepare('SELECT id FROM orders WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Order not found.' });

  db.prepare(`UPDATE orders SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(status, id);
  const updated = db
    .prepare(
      `SELECT o.*, c.full_name as customer_name, c.email as customer_email, c.phone as customer_phone,
              (SELECT COALESCE(SUM(quantity), 0) FROM order_items WHERE order_id = o.id) as item_count
       FROM orders o
       JOIN customers c ON c.id = o.customer_id
       WHERE o.id = ?`
    )
    .get(id);
  res.json({ order: updated });
});

app.patch('/api/admin/orders/:id/payment', (req, res) => {
  const id = Number(req.params.id);
  const paymentStatus = String(req.body?.payment_status || '').trim();
  const confirmOrder = Boolean(req.body?.confirm_order);

  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid order ID.' });
  if (!PAYMENT_STATUSES.includes(paymentStatus as any)) {
    return res.status(400).json({ error: 'Invalid payment status.' });
  }

  const existing = db.prepare('SELECT id, status FROM orders WHERE id = ?').get(id) as
    | { id: number; status: string }
    | undefined;
  if (!existing) return res.status(404).json({ error: 'Order not found.' });

  const verifiedAt = paymentStatus === 'Paid' ? new Date().toISOString().replace('T', ' ').slice(0, 19) : null;
  const nextOrderStatus =
    confirmOrder && paymentStatus === 'Paid' && existing.status === 'Pending'
      ? 'Confirmed'
      : existing.status;

  db.prepare(
    `UPDATE orders
     SET payment_status = ?,
         payment_verified_at = CASE WHEN ? = 'Paid' THEN COALESCE(payment_verified_at, ?) ELSE NULL END,
         status = ?,
         updated_at = datetime('now')
     WHERE id = ?`
  ).run(paymentStatus, paymentStatus, verifiedAt, nextOrderStatus, id);

  const updated = db
    .prepare(
      `SELECT o.*, c.full_name as customer_name, c.email as customer_email, c.phone as customer_phone,
              (SELECT COALESCE(SUM(quantity), 0) FROM order_items WHERE order_id = o.id) as item_count
       FROM orders o
       JOIN customers c ON c.id = o.customer_id
       WHERE o.id = ?`
    )
    .get(id);

  res.json({ order: updated });
});

// ---------------------------------------------------------------------------
// 4. CUSTOMER MANAGEMENT
// ---------------------------------------------------------------------------

app.get('/api/admin/customers', (req, res) => {
  const search = String(req.query.search || '').trim();
  const where = search ? 'WHERE c.full_name LIKE ? OR c.email LIKE ? OR c.phone LIKE ? OR c.city LIKE ?' : '';
  const params = search ? [`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`] : [];

  const rows = db
    .prepare(
      `SELECT c.*,
              COUNT(o.id) as total_orders,
              COALESCE(SUM(CASE WHEN o.status != 'Cancelled' THEN o.total_rwf ELSE 0 END), 0) as total_spent_rwf,
              MAX(o.created_at) as last_order_date
       FROM customers c
       LEFT JOIN orders o ON o.customer_id = c.id
       ${where}
       GROUP BY c.id
       ORDER BY total_spent_rwf DESC, c.created_at DESC`
    )
    .all(...params);

  res.json({ customers: rows });
});

app.get('/api/admin/customers/:id/orders', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid customer ID.' });

  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
  if (!customer) return res.status(404).json({ error: 'Customer not found.' });

  const orders = db
    .prepare(
      `SELECT o.*,
              (SELECT COALESCE(SUM(quantity), 0) FROM order_items WHERE order_id = o.id) as item_count
       FROM orders o
       WHERE o.customer_id = ?
       ORDER BY o.created_at DESC`
    )
    .all(id) as any[];

  const enriched = orders.map((o) => ({
    ...o,
    items: db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(o.id),
  }));

  res.json({ customer, orders: enriched });
});

// ---------------------------------------------------------------------------
// 5. CUSTOM CLOTHING REQUESTS
// ---------------------------------------------------------------------------

app.get('/api/admin/custom-orders', (req, res) => {
  const status = String(req.query.status || '').trim();
  const where =
    status && status !== 'All' && CUSTOM_ORDER_STATUSES.includes(status as any)
      ? 'WHERE status = ?'
      : '';
  const params = where ? [status] : [];
  const rows = db
    .prepare(`SELECT * FROM custom_orders ${where} ORDER BY created_at DESC`)
    .all(...params);

  res.json({ customOrders: rows.map(mapCustomOrderRow) });
});

app.patch('/api/admin/custom-orders/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid request ID.' });

  const existing = db.prepare('SELECT * FROM custom_orders WHERE id = ?').get(id) as any;
  if (!existing) return res.status(404).json({ error: 'Custom request not found.' });

  const nextStatus = req.body?.status !== undefined ? String(req.body.status).trim() : existing.status;
  if (!CUSTOM_ORDER_STATUSES.includes(nextStatus as any)) {
    return res.status(400).json({ error: 'Invalid custom order status.' });
  }
  const nextNotes =
    req.body?.admin_notes !== undefined
      ? String(req.body.admin_notes).trim().slice(0, 1000)
      : existing.admin_notes;

  db.prepare(
    `UPDATE custom_orders SET status = ?, admin_notes = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(nextStatus, nextNotes, id);

  const updated = db.prepare('SELECT * FROM custom_orders WHERE id = ?').get(id);
  res.json({ customOrder: mapCustomOrderRow(updated) });
});

// ---------------------------------------------------------------------------
// 6. INVENTORY
// ---------------------------------------------------------------------------

app.get('/api/admin/inventory', (req, res) => {
  const filter = String(req.query.filter || 'all').trim();
  let where = '';
  if (filter === 'low') {
    where = 'WHERE p.stock_qty > 0 AND p.stock_qty <= p.low_stock_threshold';
  } else if (filter === 'out') {
    where = 'WHERE p.stock_qty = 0';
  } else if (filter === 'healthy') {
    where = 'WHERE p.stock_qty > p.low_stock_threshold';
  }

  const rows = db
    .prepare(
      `SELECT p.*, c.name as category_name
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       ${where}
       ORDER BY p.stock_qty ASC, p.name ASC`
    )
    .all();

  const summary = db
    .prepare(
      `SELECT COUNT(*) as total,
              SUM(CASE WHEN stock_qty = 0 THEN 1 ELSE 0 END) as out_of_stock,
              SUM(CASE WHEN stock_qty > 0 AND stock_qty <= low_stock_threshold THEN 1 ELSE 0 END) as low_stock,
              COALESCE(SUM(stock_qty), 0) as total_units,
              COALESCE(SUM(stock_qty * price_rwf), 0) as inventory_value_rwf
       FROM products`
    )
    .get() as any;

  res.json({
    products: rows.map(mapProductRow),
    summary: {
      total: Number(summary.total || 0),
      outOfStock: Number(summary.out_of_stock || 0),
      lowStock: Number(summary.low_stock || 0),
      totalUnits: Number(summary.total_units || 0),
      inventoryValueRwf: Number(summary.inventory_value_rwf || 0),
    },
  });
});

// ---------------------------------------------------------------------------
// 7. NEWSLETTER SUBSCRIBERS
// ---------------------------------------------------------------------------

app.get('/api/admin/newsletter', (req, res) => {
  const search = String(req.query.search || '').trim();
  const where = search ? 'WHERE email LIKE ? OR full_name LIKE ? OR source LIKE ?' : '';
  const params = search ? [`%${search}%`, `%${search}%`, `%${search}%`] : [];
  const rows = db
    .prepare(`SELECT * FROM newsletter_subscribers ${where} ORDER BY subscribed_at DESC`)
    .all(...params);
  res.json({ subscribers: rows });
});

app.delete('/api/admin/newsletter/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid subscriber ID.' });
  db.prepare('DELETE FROM newsletter_subscribers WHERE id = ?').run(id);
  res.json({ ok: true });
});

app.get('/api/admin/newsletter/export', (req, res) => {
  const search = String(req.query.search || '').trim();
  const where = search ? 'WHERE email LIKE ? OR full_name LIKE ? OR source LIKE ?' : '';
  const params = search ? [`%${search}%`, `%${search}%`, `%${search}%`] : [];
  const rows = db
    .prepare(`SELECT email, full_name, source, status, subscribed_at FROM newsletter_subscribers ${where} ORDER BY subscribed_at DESC`)
    .all(...params) as any[];

  const lines = [
    ['Email', 'Full Name', 'Source', 'Status', 'Subscribed At'].map(sanitizeCsvCell).join(','),
    ...rows.map((r) =>
      [r.email, r.full_name, r.source, r.status, r.subscribed_at].map(sanitizeCsvCell).join(',')
    ),
  ];

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="njstore-subscribers.csv"');
  res.send(lines.join('\r\n'));
});

// ---------------------------------------------------------------------------
// 8. REPORTS & ANALYTICS
// ---------------------------------------------------------------------------

function buildReport(periodRaw: string, fromRaw: string, toRaw: string) {
  const period = ['daily', 'weekly', 'monthly', 'annual'].includes(periodRaw)
    ? (periodRaw as 'daily' | 'weekly' | 'monthly' | 'annual')
    : 'monthly';

  const today = new Date();
  const defaultFrom = new Date();
  if (period === 'daily') defaultFrom.setUTCDate(today.getUTCDate() - 30);
  else if (period === 'weekly') defaultFrom.setUTCDate(today.getUTCDate() - 84);
  else if (period === 'monthly') defaultFrom.setUTCMonth(today.getUTCMonth() - 11);
  else defaultFrom.setUTCFullYear(today.getUTCFullYear() - 3);

  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  const from = dateRe.test(fromRaw) ? fromRaw : defaultFrom.toISOString().slice(0, 10);
  const to = dateRe.test(toRaw) ? toRaw : today.toISOString().slice(0, 10);

  const fromDt = `${from} 00:00:00`;
  const toDt = `${to} 23:59:59`;

  const bucketExpr =
    period === 'daily'
      ? `strftime('%Y-%m-%d', created_at)`
      : period === 'weekly'
        ? `strftime('%Y-W%W', created_at)`
        : period === 'monthly'
          ? `strftime('%Y-%m', created_at)`
          : `strftime('%Y', created_at)`;

  const seriesRows = db
    .prepare(
      `SELECT ${bucketExpr} as bucket,
              COALESCE(SUM(CASE WHEN status != 'Cancelled' THEN total_rwf ELSE 0 END), 0) as revenue,
              COUNT(*) as orders
       FROM orders
       WHERE created_at BETWEEN ? AND ?
       GROUP BY bucket
       ORDER BY bucket ASC`
    )
    .all(fromDt, toDt) as Array<{ bucket: string; revenue: number; orders: number }>;

  const series = seriesRows.map((r) => ({
    bucket: r.bucket,
    label: r.bucket,
    revenue: Number(r.revenue),
    orders: Number(r.orders),
  }));

  const sumRow = db
    .prepare(
      `SELECT COALESCE(SUM(CASE WHEN status != 'Cancelled' THEN total_rwf ELSE 0 END), 0) as rev,
              COUNT(*) as total_orders,
              SUM(CASE WHEN status = 'Delivered' THEN 1 ELSE 0 END) as delivered_orders,
              SUM(CASE WHEN status != 'Cancelled' THEN 1 ELSE 0 END) as active_orders
       FROM orders
       WHERE created_at BETWEEN ? AND ?`
    )
    .get(fromDt, toDt) as any;

  const unitsRow = db
    .prepare(
      `SELECT COALESCE(SUM(oi.quantity), 0) as units
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE o.created_at BETWEEN ? AND ? AND o.status != 'Cancelled'`
    )
    .get(fromDt, toDt) as any;

  const bestSellingProducts = db
    .prepare(
      `SELECT oi.product_name,
              SUM(oi.quantity) as units_sold,
              SUM(oi.subtotal_rwf) as revenue_rwf
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE o.created_at BETWEEN ? AND ? AND o.status != 'Cancelled'
       GROUP BY oi.product_name
       ORDER BY revenue_rwf DESC
       LIMIT 10`
    )
    .all(fromDt, toDt)
    .map((r: any) => ({
      product_name: r.product_name,
      units_sold: Number(r.units_sold),
      revenue_rwf: Number(r.revenue_rwf),
    }));

  const totalRev = Number(sumRow.rev || 0);
  const activeOrders = Number(sumRow.active_orders || 0);

  return {
    period,
    from,
    to,
    summary: {
      totalRevenueRwf: totalRev,
      totalOrders: Number(sumRow.total_orders || 0),
      deliveredOrders: Number(sumRow.delivered_orders || 0),
      averageOrderValueRwf: activeOrders > 0 ? Math.round(totalRev / activeOrders) : 0,
      unitsSold: Number(unitsRow.units || 0),
    },
    series,
    bestSellingProducts,
  };
}

app.get('/api/admin/reports', (req, res) => {
  const report = buildReport(
    String(req.query.period || 'monthly'),
    String(req.query.from || ''),
    String(req.query.to || '')
  );
  res.json(report);
});

app.get('/api/admin/reports/export', (req, res) => {
  const report = buildReport(
    String(req.query.period || 'monthly'),
    String(req.query.from || ''),
    String(req.query.to || '')
  );

  const lines = [
    ['Report Period', 'From Date', 'To Date', 'Total Revenue (RWF)', 'Total Orders', 'Delivered Orders', 'Average Order Value (RWF)', 'Units Sold']
      .map(sanitizeCsvCell)
      .join(','),
    [
      report.period,
      report.from,
      report.to,
      report.summary.totalRevenueRwf,
      report.summary.totalOrders,
      report.summary.deliveredOrders,
      report.summary.averageOrderValueRwf,
      report.summary.unitsSold,
    ]
      .map(sanitizeCsvCell)
      .join(','),
    '',
    ['Period Bucket', 'Revenue (RWF)', 'Orders'].map(sanitizeCsvCell).join(','),
    ...report.series.map((s) => [s.bucket, s.revenue, s.orders].map(sanitizeCsvCell).join(',')),
    '',
    ['Best-Selling Product', 'Units Sold', 'Revenue (RWF)'].map(sanitizeCsvCell).join(','),
    ...report.bestSellingProducts.map((p) =>
      [p.product_name, p.units_sold, p.revenue_rwf].map(sanitizeCsvCell).join(',')
    ),
  ];

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="njstore-${report.period}-report-${report.from}-to-${report.to}.csv"`
  );
  res.send(lines.join('\r\n'));
});

// Safe error handler (never leaks stack traces to clients)
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'Image must be smaller than 5 MB.' });
    }
    return res.status(400).json({ error: err.message });
  }
  if (err?.message && String(err.message).includes('Only JPG, PNG, and WEBP')) {
    return res.status(400).json({ error: err.message });
  }
  console.error('[NJ STORE Server Error]', err?.message || err);
  res.status(500).json({ error: 'An unexpected server error occurred.' });
});

// Mount Vite in development or serve static dist/ in production
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NJ STORE server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start NJ STORE server:', err);
  process.exit(1);
});
