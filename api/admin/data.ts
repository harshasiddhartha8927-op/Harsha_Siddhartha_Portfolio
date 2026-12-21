import type { IncomingMessage, ServerResponse } from 'node:http';
import { getAuthenticatedUser } from './_authHelper.js';
import { readPortfolio, updatePortfolioData } from './_dbStore.js';
import { parseMutation } from './_portfolioMutations.js';
import { sanitizeMutationMedia } from './_media.js';
import { apiError, json, noStore, readJson, requireSameOrigin } from './_http.js';

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  noStore(res);
  res.setHeader('Allow', 'GET, POST, PUT, PATCH, DELETE');
  try {
    if (!getAuthenticatedUser(req)) { json(res, 401, { success: false, error: 'Your admin session is invalid or expired.' }); return; }
    if (req.method === 'GET') {
      const result = await readPortfolio(false, req.headers['if-none-match'] as string | undefined);
      res.setHeader('ETag', result.etag);
      if (result.notModified) { res.statusCode = 304; res.end(); return; }
      json(res, 200, { success: true, data: result.data, revision: result.revision, updatedAt: result.updatedAt });
      return;
    }
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method || '')) { json(res, 405, { success: false, error: 'Method Not Allowed' }); return; }
    requireSameOrigin(req);
    const mutation = await sanitizeMutationMedia(parseMutation(await readJson(req)));
    if (req.method === 'DELETE' && mutation.action !== 'delete') { json(res, 400, { success: false, error: 'DELETE requires a delete operation.' }); return; }
    const saved = await updatePortfolioData(mutation);
    json(res, 200, { success: true, ...saved });
  } catch (error) { apiError(res, error); }
}
