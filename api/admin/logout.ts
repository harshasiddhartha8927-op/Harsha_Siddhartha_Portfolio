import type { IncomingMessage, ServerResponse } from 'node:http';
import { clearSessionCookie } from './_authHelper.js';
import { apiError, json, noStore, requireSameOrigin } from './_http.js';
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  noStore(res); res.setHeader('Allow', 'POST');
  if (req.method !== 'POST') { json(res, 405, { error: 'Method Not Allowed' }); return; }
  try { requireSameOrigin(req); clearSessionCookie(res); json(res, 200, { success: true }); }
  catch (error) { apiError(res, error); }
}
