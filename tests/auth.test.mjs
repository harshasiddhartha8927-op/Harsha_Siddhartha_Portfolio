import test, { after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { readAuthConfig } from '../api/admin/_serverConfig.mjs';

const initial = { ...process.env };
const fixture = { NODE_ENV: 'production', PORTFOLIO_ENV: 'production', APP_ORIGIN: 'https://portfolio.example.invalid',
  ADMIN_USERNAME: 'synthetic-admin', ADMIN_PASSWORD_HASH: '$2b$10$' + 'a'.repeat(53), SESSION_SECRET: 'test-only-unique-signing-key-'.repeat(3) };
Object.assign(process.env, fixture);
const { createSessionToken, verifySessionToken, setSessionCookie, clearSessionCookie, getAuthenticatedUser } = await import('../scratch/test-server/api/admin/_authHelper.js');
const { default: session } = await import('../scratch/test-server/api/admin/session.js');
const { default: admin } = await import('../scratch/test-server/api/admin/data.js');
beforeEach(() => Object.assign(process.env, fixture));
after(() => { for (const key of Object.keys(fixture)) if (initial[key] === undefined) delete process.env[key]; else process.env[key] = initial[key]; });
const claims = () => ({ username: fixture.ADMIN_USERNAME, role: 'admin', iss: 'portfolio-admin', aud: 'portfolio-admin' });
const sign = (patch = {}, options = {}) => jwt.sign({ ...claims(), ...patch }, fixture.SESSION_SECRET, { algorithm: 'HS256', expiresIn: 3600, ...options });
function response() {
  return { statusCode: 200, headers: {}, setHeader(name, value) { this.headers[name.toLowerCase()] = value; }, end(value) { this.body = value ? JSON.parse(value) : null; } };
}
async function read(handler, token, method = 'GET') {
  const res = response();
  await handler({ method, headers: { ...(token ? { cookie: `admin_session=${token}` } : {}) } }, res);
  return res;
}

test('valid configured administrator session is accepted', () => {
  assert.deepEqual(verifySessionToken(createSessionToken(fixture.ADMIN_USERNAME)), { username: fixture.ADMIN_USERNAME, role: 'admin' });
});
test('missing, invalid, unsigned and wrong-algorithm JWTs are rejected', () => {
  for (const token of [undefined, '', 'invalid.jwt.value', 'x'.repeat(4097), jwt.sign(claims(), '', { algorithm: 'none' }), jwt.sign(claims(), fixture.SESSION_SECRET, { algorithm: 'HS384', expiresIn: 3600 })]) {
    assert.equal(verifySessionToken(token), null);
  }
});
test('expired JWT and JWT missing exp or iat are rejected', () => {
  const expired = jwt.sign({ ...claims(), iat: 1, exp: 2 }, fixture.SESSION_SECRET);
  const noExp = jwt.sign(claims(), fixture.SESSION_SECRET);
  const noIat = sign({}, { noTimestamp: true });
  for (const token of [expired, noExp, noIat]) assert.equal(verifySessionToken(token), null);
});
test('JWT expiry must be bounded and issuance cannot be in the future', () => {
  for (const token of [sign({}, { expiresIn: '24h' }), sign({ iat: Math.floor(Date.now() / 1000) + 120 }), jwt.sign({ ...claims(), iat: 2, exp: 1 }, fixture.SESSION_SECRET)]) assert.equal(verifySessionToken(token), null);
});
test('JWT issuer, audience, administrator identity and role are enforced', () => {
  for (const patch of [{ iss: 'another-issuer' }, { aud: 'another-api' }, { username: 'ordinary-user' }, { role: 'visitor' }, { role: undefined }, { username: undefined }]) assert.equal(verifySessionToken(sign(patch)), null);
  assert.equal(verifySessionToken(jwt.sign({ username: fixture.ADMIN_USERNAME, role: 'admin' }, fixture.SESSION_SECRET, { expiresIn: 3600 })), null);
});
test('historically exposed signing secret cannot configure auth or authenticate any admin route', async () => {
  // Read the already-public historical value into memory only; never add it to
  // current source, reports, snapshots, assertions, logs or test output.
  const source = execFileSync('git', ['show', '719428b2eee4ff7aba1968f6e51ad6ee1881dbd8:api/admin/authHelper.ts'], { encoding: 'utf8' });
  const match = source.match(/DEFAULT_SESSION_SECRET\s*=\s*['"]([^'"]+)['"]/);
  assert.ok(Boolean(match));
  const legacy = match[1];
  assert.ok(createHash('sha256').update(legacy).digest('hex') === '801e2cd5aa69f787d7fe7c16b2526dd70bab95e115561ca33f4579b7af4bfd4a');
  const token = jwt.sign(claims(), legacy, { expiresIn: 60 });
  assert.equal(verifySessionToken(token), null);
  assert.equal((await read(session, token)).body.authenticated, false);
  for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) assert.equal((await read(admin, token, method)).statusCode, 401);
  assert.throws(() => readAuthConfig({ ...fixture, SESSION_SECRET: legacy }), error => error.code === 'AUTH_SECRET_REVOKED');
});
test('absent environment secret has no signing or verification fallback', async () => {
  const token = createSessionToken(fixture.ADMIN_USERNAME);
  delete process.env.SESSION_SECRET;
  assert.throws(() => createSessionToken(fixture.ADMIN_USERNAME), error => error.code === 'AUTH_NOT_CONFIGURED');
  assert.equal(verifySessionToken(token), null);
  assert.equal((await read(admin, token)).statusCode, 401);
});
test('all privileged methods reject guests and invalid sessions before database access', async () => {
  for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) {
    for (const token of [undefined, 'invalid', sign({ username: 'other-user' }), sign({ role: 'visitor' })]) assert.equal((await read(admin, token, method)).statusCode, 401);
  }
  assert.equal(getAuthenticatedUser({ headers: { cookie: 'admin_session=invalid' } }), null);
});
test('production cookies are Secure, HttpOnly, SameSite Strict, host-only, and expire after one hour', () => {
  for (const clear of [false, true]) {
    const res = response();
    if (clear) clearSessionCookie(res); else setSessionCookie(res, 'test-only-token');
    const cookie = res.headers['set-cookie'];
    for (const pattern of [/; Secure/i, /; HttpOnly/i, /; SameSite=Strict/i, /; Path=\//i]) assert.match(cookie, pattern);
    assert.match(cookie, clear ? /Max-Age=0/i : /Max-Age=3600/i);
    assert.ok(!/Domain=/i.test(cookie));
  }
});
test('admin success and failure responses always carry private/no-store caching', async () => {
  for (const res of [await read(session), await read(session, createSessionToken(fixture.ADMIN_USERNAME)), await read(admin), await read(admin, 'invalid'), await read(session, undefined, 'POST')]) {
    assert.match(res.headers['cache-control'], /private.*no-store/);
    assert.equal(res.headers['cdn-cache-control'], 'no-store');
    assert.equal(res.headers['vercel-cdn-cache-control'], 'no-store');
  }
});
