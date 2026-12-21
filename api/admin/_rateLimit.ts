import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { MongoServerError } from 'mongodb';
import { getSecurityDatabase } from './_dbStore.js';
import { RATE_LIMIT_COLLECTION, readAuthConfig, readMongoConfig } from './_serverConfig.mjs';
import { PortfolioError } from './_portfolioMutations.js';

interface RateBucket { _id: string; count: number; expiresAt: Date }
let indexPromise: Promise<unknown> | undefined;

export function requestIdentity(req: IncomingMessage): string {
  // Vercel overwrites this header. Other hosts use the socket; arbitrary
  // X-Forwarded-For values are deliberately not trusted.
  const forwarded = process.env.VERCEL === '1' ? req.headers['x-vercel-forwarded-for'] : undefined;
  const address = typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : req.socket?.remoteAddress;
  return address && isIP(address) ? address : 'shared-unknown-network';
}

export async function enforceRateLimit(req: IncomingMessage, res: ServerResponse, scope: 'login' | 'contact') {
  const windowMs = scope === 'login' ? 15 * 60_000 : 10 * 60_000;
  const now = Date.now(), end = (Math.floor(now / windowMs) + 1) * windowMs;
  const retry = Math.max(1, Math.ceil((end - now) / 1000));
  try {
    const collection = (await getSecurityDatabase()).collection<RateBucket>(RATE_LIMIT_COLLECTION);
    indexPromise ??= (readMongoConfig().environment === 'production'
      ? collection.listIndexes().toArray().then(indexes => {
        if (!indexes.some(index => index.key?.expiresAt === 1 && Object.keys(index.key).length === 1 && index.expireAfterSeconds === 0)) throw new Error('Shared counter index is not provisioned');
      })
      : collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }))
      .catch(error => { indexPromise = undefined; throw error; });
    await indexPromise;
    const key = readAuthConfig().sessionSecret;
    for (const [identity, limit] of [[requestIdentity(req), scope === 'login' ? 5 : 3], ['all-networks', 30]] as const) {
      const digest = createHmac('sha256', key).update(`${readMongoConfig().environment}:${scope}:${identity}`).digest('hex');
      const _id = `${digest}:${end}`;
      const update = { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(end + windowMs) } };
      let bucket;
      try { bucket = await collection.findOneAndUpdate({ _id }, update, { upsert: true, returnDocument: 'after', includeResultMetadata: false, writeConcern: { w: 'majority' } }); }
      catch (error) {
        // Two cold instances can race on the first upsert; the unique _id
        // still gives one atomic shared counter.
        if (!(error instanceof MongoServerError) || error.code !== 11000) throw error;
        bucket = await collection.findOneAndUpdate({ _id }, { $inc: { count: 1 } }, { returnDocument: 'after', includeResultMetadata: false, writeConcern: { w: 'majority' } });
      }
      if (!bucket) throw new Error('Missing shared rate bucket');
      if (bucket.count > limit) {
        res.setHeader('Retry-After', String(retry));
        throw new PortfolioError(429, 'RATE_LIMITED', 'Too many attempts. Please try again later.');
      }
    }
  } catch (error) {
    if (error instanceof PortfolioError && error.status === 429) throw error;
    throw new PortfolioError(503, 'RATE_LIMIT_UNAVAILABLE', 'This service is temporarily unavailable. Please try again later.');
  }
}
