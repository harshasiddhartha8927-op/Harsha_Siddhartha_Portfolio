import type { IncomingMessage, ServerResponse } from 'node:http';
import { readPortfolio } from './admin/_dbStore.js';
import { apiError, json, noStore } from './admin/_http.js';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  noStore(res);
  res.setHeader('Allow', 'GET');
  if (req.method !== 'GET') { json(res, 405, { success: false, error: 'Method Not Allowed' }); return; }
  try {
    const result = await readPortfolio(true, req.headers['if-none-match'] as string | undefined);
    res.setHeader('ETag', result.etag);
    if (result.notModified) { res.statusCode = 304; res.end(); return; }
    json(res, 200, { success: true, data: result.data, revision: result.revision, updatedAt: result.updatedAt });
  } catch (error) { apiError(res, error); }
}
