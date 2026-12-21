import type { IncomingMessage, ServerResponse } from 'node:http';
import { verifyAdminCredentials, createSessionToken, setSessionCookie } from './_authHelper.js';
import { apiError, json, noStore, readJson, requireSameOrigin } from './_http.js';
import { enforceRateLimit } from './_rateLimit.js';
export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  noStore(res); res.setHeader('Allow', 'POST');
  if (req.method !== 'POST') { json(res, 405, { success: false, error: 'Method Not Allowed' }); return; }
  try {
    requireSameOrigin(req);
    const body = await readJson(req, 8192) as Record<string, unknown>;
    await enforceRateLimit(req, res, 'login');
    if (!await verifyAdminCredentials(body.username, body.password)) { json(res, 401, { success: false, error: 'Invalid login credentials.' }); return; }
    const username = body.username as string;
    setSessionCookie(res, createSessionToken(username));
    json(res, 200, { success: true, user: { username } });
  } catch (error) { apiError(res, error); }
}
