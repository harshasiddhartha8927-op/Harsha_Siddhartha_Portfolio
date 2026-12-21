import test, { mock, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { MongoClient } from 'mongodb';

Object.assign(process.env, { NODE_ENV: 'production', PORTFOLIO_ENV: 'production',
  MONGODB_URI: 'mongodb+srv://test-only:test-only@production.example.invalid/portfolio_production', MONGODB_DATABASE: 'portfolio_production', MONGODB_ALLOWED_HOSTS: 'production.example.invalid',
  ADMIN_USERNAME: 'test-only-admin', ADMIN_PASSWORD_HASH: '$2b$10$' + 'a'.repeat(53), SESSION_SECRET: 'test-only-rate-key-'.repeat(4) });
let indexPresent = true, writes = 0, indexReads = 0;
mock.method(MongoClient.prototype, 'connect', async function () { return this; });
mock.method(MongoClient.prototype, 'db', () => ({
  async command() { return { authInfo: { authenticatedUserRoles: [{ role: 'readWrite', db: 'portfolio_production' }] } }; },
  collection(name) {
    assert.equal(name, '_security_rate_limits');
    return {
      createIndex() { assert.fail('Production must never provision indexes during a request'); },
      listIndexes() { indexReads++; return { async toArray() { return indexPresent ? [{ name: 'previously-approved-custom-name', key: { expiresAt: 1 }, expireAfterSeconds: 0 }] : []; } }; },
      async findOneAndUpdate() { writes++; return { count: 1 }; },
    };
  },
}));
beforeEach(() => { indexPresent = true; writes = 0; indexReads = 0; });
after(() => mock.restoreAll());
test('production uses an approved existing TTL index and only writes rate counters', async () => {
  const { enforceRateLimit } = await import('../scratch/test-server/api/admin/_rateLimit.js?approved-index');
  await enforceRateLimit({ headers: {}, socket: { remoteAddress: '127.0.0.1' } }, { setHeader() {} }, 'login');
  assert.equal(indexReads, 1); assert.equal(writes, 2);
});
test('production fails closed without creating an index or writing counters if TTL provisioning is missing', async () => {
  indexPresent = false;
  const { enforceRateLimit } = await import('../scratch/test-server/api/admin/_rateLimit.js?missing-index');
  await assert.rejects(enforceRateLimit({ headers: {}, socket: { remoteAddress: '127.0.0.1' } }, { setHeader() {} }, 'login'), { code: 'RATE_LIMIT_UNAVAILABLE' });
  assert.equal(indexReads, 1); assert.equal(writes, 0);
});
