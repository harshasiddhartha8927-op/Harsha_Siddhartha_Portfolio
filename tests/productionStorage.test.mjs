import test, { mock, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { MongoClient } from 'mongodb';

Object.assign(process.env, { NODE_ENV: 'production', PORTFOLIO_ENV: 'production',
  MONGODB_URI: 'mongodb+srv://test-only:test-only@production.example.invalid/portfolio_production', MONGODB_DATABASE: 'portfolio_production', MONGODB_ALLOWED_HOSTS: 'production.example.invalid' });
let roles = [], roleChecks = 0, dataReads = 0;
mock.method(MongoClient.prototype, 'connect', async function () { return this; });
mock.method(MongoClient.prototype, 'close', async () => {});
mock.method(MongoClient.prototype, 'db', name => {
  assert.equal(name, 'portfolio_production');
  return {
    async command(command) { assert.deepEqual(command, { connectionStatus: 1, showPrivileges: false }); roleChecks++; return { authInfo: { authenticatedUserRoles: roles } }; },
    collection() { return { async findOne() { dataReads++; return null; } }; },
  };
});
const { default: portfolio } = await import('../scratch/test-server/api/portfolio.js');
const { closePortfolioConnection } = await import('../scratch/test-server/api/admin/_dbStore.js');
async function request() {
  const res = { headers: {}, statusCode: 200, setHeader(name, value) { this.headers[name] = value; }, end(value) { this.body = JSON.parse(value); } };
  await portfolio({ method: 'GET', headers: {} }, res); return res;
}
beforeEach(async () => { await closePortfolioConnection(); roleChecks = 0; dataReads = 0; });
after(() => mock.restoreAll());
test('production rejects atlasAdmin credentials before returning any portfolio data', async () => {
  roles = [{ role: 'atlasAdmin', db: 'admin' }];
  const res = await request();
  assert.equal(res.statusCode, 503); assert.equal(res.body.code, 'DATABASE_ROLE_REVIEW_REQUIRED');
  assert.equal(dataReads, 0); assert.equal(roleChecks, 1);
});
test('production requires the intended database role and checks it once per cached connection', async () => {
  roles = [{ role: 'readWrite', db: 'portfolio_production' }];
  assert.equal((await request()).statusCode, 200); assert.equal((await request()).statusCode, 200);
  assert.equal(roleChecks, 1); assert.equal(dataReads, 2);
});
test('production rejects a role on a different database', async () => {
  roles = [{ role: 'readWrite', db: 'another_database' }];
  assert.equal((await request()).statusCode, 503); assert.equal(dataReads, 0);
});
