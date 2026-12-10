import crypto from 'crypto';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

// Signing key strictly in server memory (env override or random 256-bit boot secret)
const SESSION_SECRET =
  process.env.DASHPRO_SESSION_SECRET && process.env.DASHPRO_SESSION_SECRET.length >= 32
    ? process.env.DASHPRO_SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

interface ClaimedOwnerRecord {
  usernameLower: string;
  displayUsername: string;
  salt: string;
  hashHex: string;
}

interface SessionPayload {
  sub: string;
  owner: string;
  mode: 'env' | 'claimed';
  jti: string;
  epoch: number;
  iat: number;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  ownerSession?: SessionPayload;
}

let claimedOwner: ClaimedOwnerRecord | null = null;
let sessionEpoch = 1;
const revokedJtis = new Set<string>();
const failedLoginTracker = new Map<string, { count: number; lockedUntil: number }>();

function hasEnvCredentials(): boolean {
  const pwd = process.env.DASHPRO_OWNER_PASSWORD?.trim() || '';
  const hash = process.env.DASHPRO_OWNER_PASSWORD_HASH?.trim() || '';
  return pwd.length > 0 || hash.length > 0;
}

function getAuthMode(): 'env' | 'claimed' | 'setup_required' {
  if (hasEnvCredentials()) return 'env';
  if (claimedOwner) return 'claimed';
  return 'setup_required';
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function timingSafeTextEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(sha256Hex(a), 'hex');
  const bufB = Buffer.from(sha256Hex(b), 'hex');
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyScryptHex(password: string, salt: string, expectedHashHex: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHashHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function verifyOwnerPassword(username: string, password: string): {
  ok: boolean;
  displayUsername: string;
  mode: 'env' | 'claimed';
} | null {
  const normalizedUser = username.trim().toLowerCase();
  if (!normalizedUser || !password) return null;

  if (hasEnvCredentials()) {
    const envUserRaw = (process.env.DASHPRO_OWNER_USERNAME || 'owner').trim();
    const envUserLower = envUserRaw.toLowerCase();
    const userMatches = timingSafeTextEqual(normalizedUser, envUserLower);

    const envHash = process.env.DASHPRO_OWNER_PASSWORD_HASH?.trim() || '';
    const envPlain = process.env.DASHPRO_OWNER_PASSWORD?.trim() || '';

    let passMatches = false;
    if (envHash.includes(':')) {
      const [salt, hex] = envHash.split(':');
      if (salt && hex) passMatches = verifyScryptHex(password, salt, hex);
    } else if (envPlain) {
      passMatches = timingSafeTextEqual(password, envPlain);
    }

    if (userMatches && passMatches) {
      return { ok: true, displayUsername: envUserRaw, mode: 'env' };
    }
    return null;
  }

  if (claimedOwner) {
    const userMatches = timingSafeTextEqual(normalizedUser, claimedOwner.usernameLower);
    const passMatches = verifyScryptHex(password, claimedOwner.salt, claimedOwner.hashHex);
    if (userMatches && passMatches) {
      return { ok: true, displayUsername: claimedOwner.displayUsername, mode: 'claimed' };
    }
  }

  return null;
}

function signSessionToken(owner: string, mode: 'env' | 'claimed'): string {
  const now = Date.now();
  const payload: SessionPayload = {
    sub: sha256Hex(owner.toLowerCase()).slice(0, 16),
    owner,
    mode,
    jti: crypto.randomUUID(),
    epoch: sessionEpoch,
    iat: now,
    exp: now + TOKEN_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, sig] = parts;
  if (!encodedPayload || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.exp <= Date.now()) return null;
    if (parsed.epoch !== sessionEpoch) return null;
    if (revokedJtis.has(parsed.jti)) return null;
    if (getAuthMode() === 'setup_required') return null;
    return parsed;
  } catch {
    return null;
  }
}

function getClientKey(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || 'local';
}

function requireOwnerAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ authenticated: false, error: 'Authentication required.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ authenticated: false, error: 'Invalid or expired session.' });
    return;
  }
  req.ownerSession = session;
  next();
}

function validateUsername(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.length < 3 || trimmed.length > 64) return null;
  if (!/^[a-zA-Z0-9._@-]+$/.test(trimmed)) return null;
  return trimmed;
}

function validatePassword(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  if (raw.length < 10 || raw.length > 128) return null;
  return raw;
}

interface ProofExportItem {
  project: string;
  action: string;
  metric: string;
  stack: string[];
  xyzBullet?: string;
}

function escapeLatex(input: string): string {
  return input
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/([&%$#_{}])/g, '\\$1')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}');
}

function sanitizeString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  const jsonParser = express.json({ limit: '256kb' });
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.body !== undefined && req.body !== null) {
      next();
      return;
    }
    jsonParser(req, res, next);
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      app: 'DashPro: Software Edition',
      stack: 'ERN (Express + React + Node)',
      database: 'none',
      runtime: 'client-pyodide',
      authRequired: true,
    });
  });

  // Public auth status check (never exposes usernames, hashes, or workspace data)
  app.get('/api/auth/status', (_req: Request, res: Response) => {
    const mode = getAuthMode();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      configured: mode !== 'setup_required',
      mode,
    });
  });

  // One-time custom owner setup when env credentials are not pre-set
  app.post('/api/auth/setup', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    if (getAuthMode() !== 'setup_required') {
      res.status(409).json({
        error: 'Owner credentials are already configured on the server.',
      });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const username = validateUsername(body.username);
    const password = validatePassword(body.password);

    if (!username) {
      res.status(400).json({
        error: 'Custom login handle must be 3–64 characters (letters, numbers, ., _, @, -).',
      });
      return;
    }
    if (!password) {
      res.status(400).json({
        error: 'Password must be at least 10 characters.',
      });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hashHex = crypto.scryptSync(password, salt, 64).toString('hex');

    claimedOwner = {
      usernameLower: username.toLowerCase(),
      displayUsername: username,
      salt,
      hashHex,
    };

    const token = signSessionToken(username, 'claimed');
    res.status(201).json({
      authenticated: true,
      token,
      owner: username,
      mode: 'claimed',
    });
  });

  // Server-verified owner login with rate-limiting and constant-time checks
  app.post('/api/auth/login', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const mode = getAuthMode();
    if (mode === 'setup_required') {
      res.status(409).json({ error: 'Complete initial owner login setup first.' });
      return;
    }

    const clientKey = getClientKey(req);
    const tracker = failedLoginTracker.get(clientKey);
    const now = Date.now();
    if (tracker && tracker.lockedUntil > now) {
      const waitSecs = Math.ceil((tracker.lockedUntil - now) / 1000);
      res.setHeader('Retry-After', String(waitSecs));
      res.status(429).json({
        error: `Too many failed attempts. Try again in ${Math.ceil(waitSecs / 60)} minute(s).`,
      });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const username = typeof body.username === 'string' ? body.username : '';
    const password = typeof body.password === 'string' ? body.password : '';

    const verified = verifyOwnerPassword(username, password);
    if (!verified) {
      const prevCount = tracker && tracker.lockedUntil <= now ? tracker.count : 0;
      const nextCount = prevCount + 1;
      failedLoginTracker.set(clientKey, {
        count: nextCount,
        lockedUntil: nextCount >= MAX_FAILED_ATTEMPTS ? now + LOCKOUT_MS : 0,
      });
      res.status(401).json({ error: 'Invalid owner credentials.' });
      return;
    }

    failedLoginTracker.delete(clientKey);
    const token = signSessionToken(verified.displayUsername, verified.mode);
    res.json({
      authenticated: true,
      token,
      owner: verified.displayUsername,
      mode: verified.mode,
    });
  });

  app.get('/api/auth/session', requireOwnerAuth, (req: AuthenticatedRequest, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      authenticated: true,
      owner: req.ownerSession!.owner,
      mode: req.ownerSession!.mode,
      expiresAt: req.ownerSession!.exp,
    });
  });

  app.post('/api/auth/logout', requireOwnerAuth, (req: AuthenticatedRequest, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.ownerSession?.jti) {
      revokedJtis.add(req.ownerSession.jti);
    }
    sessionEpoch += 1;
    res.json({ ok: true, authenticated: false });
  });

  // Rotate custom claimed owner login credentials (authenticated + current password required)
  app.post('/api/auth/credentials', requireOwnerAuth, (req: AuthenticatedRequest, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    if (hasEnvCredentials()) {
      res.status(403).json({
        error: 'Credentials are locked to server environment secrets (DASHPRO_OWNER_USERNAME / DASHPRO_OWNER_PASSWORD).',
      });
      return;
    }
    if (!claimedOwner) {
      res.status(409).json({ error: 'No runtime owner account configured.' });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newUsername = validateUsername(body.newUsername);
    const newPassword = validatePassword(body.newPassword);

    if (!verifyScryptHex(currentPassword, claimedOwner.salt, claimedOwner.hashHex)) {
      res.status(401).json({ error: 'Current password verification failed.' });
      return;
    }
    if (!newUsername) {
      res.status(400).json({
        error: 'New login handle must be 3–64 characters (letters, numbers, ., _, @, -).',
      });
      return;
    }
    if (!newPassword) {
      res.status(400).json({ error: 'New password must be at least 10 characters.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hashHex = crypto.scryptSync(newPassword, salt, 64).toString('hex');
    claimedOwner = {
      usernameLower: newUsername.toLowerCase(),
      displayUsername: newUsername,
      salt,
      hashHex,
    };
    sessionEpoch += 1;
    const token = signSessionToken(newUsername, 'claimed');
    res.json({
      authenticated: true,
      token,
      owner: newUsername,
      mode: 'claimed',
    });
  });

  app.post('/api/export/resume', requireOwnerAuth, (req: Request, res: Response) => {
    const body = req.body as { format?: unknown; items?: unknown };
    const format = body?.format === 'markdown' ? 'markdown' : 'latex';
    if (!Array.isArray(body?.items) || body.items.length > 100) {
      res.status(400).json({ error: 'Provide up to 100 valid proof entries.' });
      return;
    }

    const cleaned: ProofExportItem[] = body.items
      .map((raw) => {
        const item = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
        const stack = Array.isArray(item.stack)
          ? item.stack
              .filter((s): s is string => typeof s === 'string')
              .map((s) => s.trim().slice(0, 40))
              .filter(Boolean)
              .slice(0, 12)
          : [];
        return {
          project: sanitizeString(item.project, 120),
          action: sanitizeString(item.action, 400),
          metric: sanitizeString(item.metric, 160),
          stack,
          xyzBullet: sanitizeString(item.xyzBullet, 500),
        };
      })
      .filter((item) => item.project.length > 0 && item.action.length > 0);

    if (cleaned.length === 0) {
      res.status(400).json({ error: 'No valid entries found to export.' });
      return;
    }

    if (format === 'latex') {
      const lines = [
        '% Generated by DashPro: Software Edition',
        '\\resumeItemListStart',
        ...cleaned.map((item) => {
          const text =
            item.xyzBullet ||
            `${item.action}${item.metric ? `, achieving ${item.metric}` : ''}${
              item.stack.length > 0 ? ` using ${item.stack.join(', ')}` : ''
            }.`;
          return `  \\resumeItem{\\textbf{${escapeLatex(item.project)}:} ${escapeLatex(text)}}`;
        }),
        '\\resumeItemListEnd',
      ];
      res.json({ format: 'latex', filename: 'dashpro-bullets.tex', content: lines.join('\n') });
      return;
    }

    const mdLines = [
      '# DashPro: Software Edition — Proof Ledger',
      '',
      ...cleaned.map((item) => {
        const text =
          item.xyzBullet ||
          `${item.action}${item.metric ? ` — **${item.metric}**` : ''}${
            item.stack.length > 0 ? ` (${item.stack.join(', ')})` : ''
          }`;
        return `- **${item.project}**: ${text}`;
      }),
    ];
    res.json({ format: 'markdown', filename: 'dashpro-proofs.md', content: mdLines.join('\n') });
  });

  app.post('/api/vault/validate', requireOwnerAuth, (req: Request, res: Response) => {
    const payload = req.body as Record<string, unknown>;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      res.status(400).json({ valid: false, error: 'Vault payload must be a JSON object.' });
      return;
    }
    const proofsCount = Array.isArray(payload.proofs) ? payload.proofs.length : 0;
    const taskDeadlinesCount = Array.isArray(payload.taskDeadlines)
      ? payload.taskDeadlines.length
      : 0;
    const overallLogsCount = Array.isArray(payload.overallLogs) ? payload.overallLogs.length : 0;
    res.json({
      valid: true,
      summary: { proofsCount, taskDeadlinesCount, overallLogsCount },
    });
  });

  return app;
}

async function startServer() {
  const app = createApp();

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DashPro: Software Edition listening on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL && !process.env.VERCEL_ENV) {
  startServer();
}
