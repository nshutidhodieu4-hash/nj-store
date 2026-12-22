import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { Request, Response, NextFunction } from 'express';
import { db } from './db.ts';

export const SESSION_COOKIE_NAME = 'njstore_admin_sid';
const SESSION_TTL_HOURS = 24;

export interface AuthenticatedAdmin {
  id: number;
  name: string;
  email: string;
  role: string;
  avatar_initials: string;
  csrf_token: string;
  session_id: number;
}

declare global {
  namespace Express {
    interface Request {
      admin?: AuthenticatedAdmin;
    }
  }
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function createSession(adminId: number, req: Request, res: Response): { csrfToken: string } {
  // Purge expired sessions opportunistically
  db.prepare(`DELETE FROM admin_sessions WHERE expires_at <= datetime('now')`).run();

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const csrfToken = crypto.randomBytes(24).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_TTL_HOURS * 3600 * 1000)
    .toISOString()
    .replace('T', ' ')
    .slice(0, 19);

  db.prepare(
    `INSERT INTO admin_sessions (token_hash, admin_id, csrf_token, expires_at, ip_address, user_agent)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    tokenHash,
    adminId,
    csrfToken,
    expiresAt,
    (req.ip || '').slice(0, 64),
    String(req.headers['user-agent'] || '').slice(0, 255)
  );

  // Set HttpOnly; Secure; SameSite=None; Partitioned directly so cookies work reliably
  // across HTTPS cross-site preview iframes and reverse proxies.
  const maxAgeSeconds = SESSION_TTL_HOURS * 3600;
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${rawToken}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=None; Partitioned`
  );

  return { csrfToken };
}

export function clearSessionCookie(res: Response) {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

export function destroySession(req: Request, res: Response) {
  const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof rawToken === 'string' && rawToken.length > 0) {
    db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(hashToken(rawToken));
  }
  clearSessionCookie(res);
}

function getExpectedHost(req: Request): string {
  const xfHost = req.headers['x-forwarded-host'];
  if (typeof xfHost === 'string' && xfHost.trim()) {
    return xfHost.split(',')[0].trim().toLowerCase();
  }
  return String(req.headers.host || '').trim().toLowerCase();
}

export function verifyOrigin(req: Request): boolean {
  const origin = req.headers.origin;
  if (!origin || typeof origin !== 'string') {
    // Allow non-browser or same-origin requests without Origin only if X-Requested-With or CSRF is checked
    return true;
  }
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const expectedHost = getExpectedHost(req);
    if (!expectedHost) return false;
    return originHost === expectedHost;
  } catch {
    return false;
  }
}

export function requireAdminAuth(req: Request, res: Response, next: NextFunction) {
  const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof rawToken !== 'string' || rawToken.length < 32) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  const tokenHash = hashToken(rawToken);
  const row = db
    .prepare(
      `SELECT s.id as session_id, s.csrf_token, s.expires_at,
              a.id, a.name, a.email, a.role, a.avatar_initials
       FROM admin_sessions s
       JOIN admins a ON a.id = s.admin_id
       WHERE s.token_hash = ? AND s.expires_at > datetime('now')`
    )
    .get(tokenHash) as AuthenticatedAdmin | undefined;

  if (!row) {
    clearSessionCookie(res);
    return res.status(401).json({ error: 'Session expired or invalid' });
  }

  db.prepare(`UPDATE admin_sessions SET last_seen_at = datetime('now') WHERE id = ?`).run(row.session_id);
  req.admin = row;
  next();
}

export function requireCsrf(req: Request, res: Response, next: NextFunction) {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return next();
  }

  if (!verifyOrigin(req)) {
    return res.status(403).json({ error: 'Cross-origin request rejected' });
  }

  const headerToken = req.headers['x-csrf-token'];
  const sessionToken = req.admin?.csrf_token;
  if (typeof headerToken !== 'string' || !sessionToken) {
    return res.status(403).json({ error: 'Missing CSRF token' });
  }

  const bufA = Buffer.from(headerToken);
  const bufB = Buffer.from(sessionToken);
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return res.status(403).json({ error: 'Invalid CSRF token' });
  }

  next();
}

export function verifyImageMagicBytes(filePath: string): { valid: boolean; ext: string } {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buffer = Buffer.alloc(12);
    const bytesRead = fs.readSync(fd, buffer, 0, 12, 0);
    if (bytesRead < 12) return { valid: false, ext: '' };

    // JPEG: FF D8 FF
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
      return { valid: true, ext: '.jpg' };
    }
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    ) {
      return { valid: true, ext: '.png' };
    }
    // WEBP: RIFF....WEBP
    if (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      return { valid: true, ext: '.webp' };
    }

    return { valid: false, ext: '' };
  } finally {
    fs.closeSync(fd);
  }
}

export function safeDeleteUpload(publicUrl: string, baseDir: string) {
  if (!publicUrl || !publicUrl.startsWith('/uploads/')) return;
  const filename = path.basename(publicUrl);
  if (!filename || filename === '.' || filename === '..') return;
  const resolvedBase = path.resolve(baseDir);
  const resolvedPath = path.resolve(resolvedBase, filename);
  if (!resolvedPath.startsWith(resolvedBase + path.sep)) return;
  try {
    if (fs.existsSync(resolvedPath)) {
      fs.unlinkSync(resolvedPath);
    }
  } catch {
    // Ignore cleanup errors
  }
}

export function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const trimmed = str.replace(/\r?\n/g, ' ');
  const formulaSafe = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && email.length <= 180;
}

export function isSafeImageUrl(url: string): boolean {
  if (!url) return true;
  const trimmed = url.trim();
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/src/assets/images/')) {
    return !trimmed.includes('..');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function sanitizePhoneForWhatsApp(phone: string): string {
  return String(phone || '').replace(/\D/g, '');
}
