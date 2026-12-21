import type { IncomingMessage, ServerResponse } from 'node:http';
import { PortfolioError } from './_portfolioMutations.js';
import { ConfigurationError, readAppOrigin } from './_serverConfig.mjs';

export function noStore(res: ServerResponse) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  res.setHeader('CDN-Cache-Control', 'no-store');
  res.setHeader('Vercel-CDN-Cache-Control', 'no-store');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
}

export function json(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.end(JSON.stringify(body));
}

export function apiError(res: ServerResponse, error: unknown) {
  const known = error instanceof PortfolioError || error instanceof ConfigurationError;
  const status = known ? error.status : 500;
  const message = known ? error.message : 'The request could not be completed. Try again.';
  const code = known ? error.code : 'SERVER_ERROR';
  // Never send or log raw driver errors, connection strings, or credentials.
  json(res, status, { success: false, error: message, code });
}

export function requireSameOrigin(req: IncomingMessage) {
  const target = readAppOrigin();
  // Development accepts the actual local host, never forwarded client headers.
  const expected = target || `http://${req.headers.host || ''}`;
  const { origin, referer } = req.headers;
  try {
    const validOrigin = origin === undefined || (typeof origin === 'string' && origin === expected && new URL(origin).origin === expected);
    const validReferer = referer === undefined || (typeof referer === 'string' && new URL(referer).origin === expected);
    if ((origin !== undefined || referer !== undefined) && validOrigin && validReferer
      && (!req.headers['sec-fetch-site'] || req.headers['sec-fetch-site'] === 'same-origin')
      && (!req.headers['sec-fetch-mode'] || req.headers['sec-fetch-mode'] !== 'navigate')) return;
  } catch { /* Invalid or missing origins fail closed. */ }
  throw new PortfolioError(403, 'ORIGIN_FORBIDDEN', 'This request origin is not allowed.');
}

export async function readJson(req: IncomingMessage & { body?: unknown }, limit = 4 * 1024 * 1024): Promise<unknown> {
  if (String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase() !== 'application/json') throw new PortfolioError(415, 'JSON_REQUIRED', 'Use application/json for this request.');
  const declaredSize = Number(req.headers['content-length']);
  if (Number.isFinite(declaredSize) && declaredSize > limit) throw new PortfolioError(413, 'REQUEST_TOO_LARGE', 'Request data is too large.');
  let raw: unknown = req.body;
  if (raw === undefined) {
    const chunks: Buffer[] = []; let size = 0;
    for await (const chunk of req) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      size += buffer.length;
      if (size > limit) throw new PortfolioError(413, 'REQUEST_TOO_LARGE', 'This upload is too large. Use an externally hosted media URL.');
      chunks.push(buffer);
    }
    raw = Buffer.concat(chunks).toString('utf8');
  }
  if (Buffer.isBuffer(raw)) raw = raw.toString('utf8');
  if (typeof raw === 'string') {
    if (Buffer.byteLength(raw) > limit) throw new PortfolioError(413, 'REQUEST_TOO_LARGE', 'Request data is too large.');
    try { raw = JSON.parse(raw); } catch { throw new PortfolioError(400, 'INVALID_JSON', 'The request contains invalid JSON.'); }
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new PortfolioError(400, 'INVALID_JSON', 'Expected a JSON object.');
  if (Buffer.byteLength(JSON.stringify(raw)) > limit) throw new PortfolioError(413, 'REQUEST_TOO_LARGE', 'Request data is too large.');
  return raw;
}
