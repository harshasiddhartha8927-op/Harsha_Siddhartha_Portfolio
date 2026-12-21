import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createHash } from 'node:crypto';
import { parseCookie, stringifySetCookie } from 'cookie';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { readAuthConfig } from './_serverConfig.mjs';

const COOKIE_NAME = 'admin_session';
export const SESSION_SECONDS = 3600;
export function getSessionSecret(): string { return readAuthConfig().sessionSecret; }
export function getAdminUsername(): string { return readAuthConfig().username; }
export function getAdminPasswordHash(): string { return readAuthConfig().passwordHash; }

export async function verifyAdminCredentials(username?: unknown, password?: unknown): Promise<boolean> {
  const config = readAuthConfig();
  if (typeof username !== 'string' || username.length > 128 || typeof password !== 'string' || !password || Buffer.byteLength(password) > 72) return false;
  if (createHash('sha256').update(password).digest('hex') === '240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9') return false;
  // Compare even for an unknown username to avoid a cheap account enumeration path.
  const valid = await bcrypt.compare(password, config.passwordHash);
  return username === config.username && valid;
}
export function createSessionToken(username: string): string {
  const config = readAuthConfig();
  if (username !== config.username) throw new Error('Invalid admin identity.');
  return jwt.sign({ username, role: 'admin' }, config.sessionSecret, { algorithm: 'HS256', expiresIn: SESSION_SECONDS, issuer: 'portfolio-admin', audience: 'portfolio-admin' });
}
export function verifySessionToken(token?: string): { username: string; role: 'admin' } | null {
  if (!token || token.length > 4096) return null;
  try {
    const config = readAuthConfig();
    const decoded = jwt.verify(token, config.sessionSecret, { algorithms: ['HS256'], issuer: 'portfolio-admin', audience: 'portfolio-admin', maxAge: SESSION_SECONDS });
    if (typeof decoded === 'string' || decoded.role !== 'admin' || decoded.username !== config.username) return null;
    // jsonwebtoken checks an exp claim when present; require one explicitly so
    // a signed token cannot omit its expiry or request an excessive lifetime.
    if (typeof decoded.exp !== 'number' || typeof decoded.iat !== 'number'
      || !Number.isSafeInteger(decoded.exp) || !Number.isSafeInteger(decoded.iat)
      || decoded.exp <= decoded.iat || decoded.exp - decoded.iat > SESSION_SECONDS
      || decoded.iat > Math.floor(Date.now() / 1000) + 30) return null;
    return { username: config.username, role: 'admin' };
  } catch { return null; }
}
export function parseCookies(req: IncomingMessage) {
  try { return parseCookie(req.headers.cookie || ''); } catch { return {}; }
}
function cookie(res: ServerResponse, value: string, maxAge: number) {
  res.setHeader('Set-Cookie', stringifySetCookie({ name: COOKIE_NAME, value, httpOnly: true,
    secure: process.env.NODE_ENV === 'production', sameSite: 'strict', maxAge, path: '/',
  }));
}
export function setSessionCookie(res: ServerResponse, token: string): void { cookie(res, token, SESSION_SECONDS); }
export function clearSessionCookie(res: ServerResponse): void { cookie(res, '', 0); }
export function getAuthenticatedUser(req: IncomingMessage): { username: string } | null {
  const decoded = verifySessionToken(parseCookies(req)[COOKIE_NAME]);
  return decoded ? { username: decoded.username } : null;
}
