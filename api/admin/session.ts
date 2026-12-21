import type { IncomingMessage, ServerResponse } from 'node:http';
import { getAuthenticatedUser } from './_authHelper.js';
import { json, noStore } from './_http.js';
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  noStore(res); res.setHeader('Allow', 'GET');
  if (req.method !== 'GET') { json(res, 405, { error: 'Method Not Allowed' }); return; }
  const user = getAuthenticatedUser(req);
  json(res, 200, { authenticated: Boolean(user), ...(user ? { user } : {}) });
}
