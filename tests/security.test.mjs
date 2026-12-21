import test, { beforeEach, after, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MongoClient } from 'mongodb';
import bcrypt from 'bcryptjs';
import nodemailer from 'nodemailer';
import { spawnSync } from 'node:child_process';

Object.assign(process.env, { NODE_ENV: 'development', PORTFOLIO_ENV: 'development', APP_ORIGIN: 'http://test.local',
  MONGODB_URI: 'mongodb+srv://test-only:test-only@cluster011.qw22e2u.mongodb.net/portfolio_db',
  MONGODB_DATABASE: 'portfolio_db', MONGODB_ALLOWED_HOSTS: 'cluster011.qw22e2u.mongodb.net', DEV_DNS_SERVERS: '',
  ADMIN_USERNAME: 'synthetic-admin', ADMIN_PASSWORD_HASH: bcrypt.hashSync('synthetic-password', 10), SESSION_SECRET: 'test-only-session-'.repeat(4),
  EMAIL_SERVICE_API_KEY: 'test-only-email-key', EMAIL_FROM: 'Portfolio QA <sender@example.invalid>',
});
let buckets = new Map(), fail = false, deliveries = [], now = 1234560000000, deliveryMode = 'ok';
let smtpOptions, smtpMessages = [], smtpCloses = 0;
mock.method(nodemailer, 'createTransport', options => {
  smtpOptions = options;
  return {
    async sendMail(message) {
      smtpMessages.push(message);
      if (deliveryMode === 'throw') throw new Error('private-test-smtp-credential-detail');
      return deliveryMode === 'ok' ? { accepted: message.to, rejected: [] } : { accepted: [], rejected: message.to };
    },
    close() { smtpCloses++; },
  };
});
const originalNow = Date.now;
mock.method(Date, 'now', () => now);
mock.method(MongoClient.prototype, 'connect', async function () { return this; });
const counters = {
  async createIndex(keys, options) { assert.equal(options.expireAfterSeconds, 0); return 'expiresAt_1'; },
  async findOneAndUpdate(filter, update, options) {
    if (fail) throw new Error('private-test-driver-detail');
    assert.equal(options.writeConcern.w, 'majority');
    const old = buckets.get(filter._id) || { _id: filter._id, count: 0, ...update.$setOnInsert };
    const next = { ...old, count: old.count + 1 }; buckets.set(filter._id, next); return structuredClone(next);
  },
};
mock.method(MongoClient.prototype, 'db', () => ({ collection(name) {
  if (name === '_security_rate_limits') return counters;
  assert.equal(name, 'portfolio');
  return { async findOne() { return { data: { contact: { email: 'owner@example.invalid' } } }; } };
} }));
mock.method(globalThis, 'fetch', async (url, options) => {
  deliveries.push({ url, body: JSON.parse(options.body) });
  if (deliveryMode === 'throw') throw new Error('private-test-provider-detail');
  return { ok: deliveryMode === 'ok' };
});
const { default: login } = await import('../scratch/test-server/api/admin/login.js');
const { default: logout } = await import('../scratch/test-server/api/admin/logout.js');
const { default: session } = await import('../scratch/test-server/api/admin/session.js');
const { default: contact } = await import('../scratch/test-server/api/send-email.js');
const { requestIdentity } = await import('../scratch/test-server/api/admin/_rateLimit.js');
const { apiError, readJson } = await import('../scratch/test-server/api/admin/_http.js');

async function request(handler, body, headers = {}, method = 'POST') {
  const res = { statusCode: 200, headers: {}, setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    end(value) { this.raw = value; this.body = value ? JSON.parse(value) : null; } };
  await handler({ method, body, socket: { remoteAddress: '127.0.0.1' }, headers: { host: 'test.local', origin: 'http://test.local', 'content-type': 'application/json', ...headers } }, res);
  return res;
}
beforeEach(() => { buckets.clear(); fail = false; deliveries = []; smtpOptions = undefined; smtpMessages = []; smtpCloses = 0; now = 1234560000000; deliveryMode = 'ok'; delete process.env.VERCEL;
  Object.assign(process.env, { NODE_ENV: 'development', PORTFOLIO_ENV: 'development', APP_ORIGIN: 'http://test.local', EMAIL_PROVIDER: 'resend', GMAIL_USER: '', GMAIL_APP_PASSWORD: '', EMAIL_SERVICE_API_KEY: 'test-only-email-key', RESEND_API_KEY: '', EMAIL_FROM: 'Portfolio QA <sender@example.invalid>' });
});
after(() => { mock.restoreAll(); assert.equal(Date.now, originalNow); });

test('successful login uses one-hour HttpOnly SameSite cookies and session verification', async () => {
  const response = await request(login, { username: 'synthetic-admin', password: 'synthetic-password' });
  assert.equal(response.statusCode, 200);
  const cookie = response.headers['set-cookie'];
  assert.match(cookie, /HttpOnly/i); assert.match(cookie, /SameSite=Strict/i); assert.match(cookie, /Max-Age=3600/i);
  assert.ok(!response.raw.includes('synthetic-password'));
  const read = await request(session, undefined, { cookie: cookie.split(';')[0] }, 'GET');
  assert.equal(read.body.authenticated, true);
  const loggedOut = await request(logout);
  assert.equal(loggedOut.statusCode, 200); assert.match(loggedOut.headers['set-cookie'], /Max-Age=0/i);
});
test('login throttles repeated wrong credentials across handler instances and recovers after expiry', async () => {
  for (let attempt = 0; attempt < 5; attempt++) assert.equal((await request(login, { username: 'unknown', password: 'wrong' })).statusCode, 401);
  const blocked = await request(login, { username: 'synthetic-admin', password: 'synthetic-password' });
  assert.equal(blocked.statusCode, 429); assert.ok(Number(blocked.headers['retry-after']) > 0);
  const { default: otherInstance } = await import('../scratch/test-server/api/admin/login.js?other-instance');
  assert.equal((await request(otherInstance, { username: 'unknown', password: 'wrong' }, { 'x-forwarded-for': '192.0.2.44' })).statusCode, 429);
  now += 15 * 60_000;
  assert.equal((await request(login, { username: 'synthetic-admin', password: 'synthetic-password' })).statusCode, 200);
  assert.ok([...buckets.keys()].every(key => !key.includes('127.0.0.1')));
});
test('distributed login guessing hits the shared account-wide limit', async () => {
  process.env.VERCEL = '1';
  for (let index = 1; index <= 30; index++) assert.equal((await request(login, { username: 'unknown', password: 'wrong' }, { 'x-vercel-forwarded-for': `192.0.2.${index}` })).statusCode, 401);
  assert.equal((await request(login, { username: 'unknown', password: 'wrong' }, { 'x-vercel-forwarded-for': '192.0.2.31' })).statusCode, 429);
});
test('concurrent login attempts share atomic counters instead of per-instance limits', async () => {
  const responses = await Promise.all(Array.from({ length: 20 }, () => request(login, { username: 'unknown', password: 'wrong' })));
  assert.equal(responses.filter(response => response.statusCode === 401).length, 5);
  assert.equal(responses.filter(response => response.statusCode === 429).length, 15);
});
test('rate storage failure fails closed without leaking driver details', async () => {
  fail = true;
  const response = await request(login, { username: 'synthetic-admin', password: 'synthetic-password' });
  assert.equal(response.statusCode, 503); assert.ok(!response.raw.includes('private-test'));
});
test('login and logout reject absent and foreign origins; methods remain restricted', async () => {
  for (const handler of [login, logout, contact]) {
    assert.equal((await request(handler, {}, { origin: undefined })).statusCode, 403);
    assert.equal((await request(handler, {}, { origin: 'http://attacker.invalid', 'x-forwarded-host': 'attacker.invalid' })).statusCode, 403);
    assert.equal((await request(handler, {}, {}, 'GET')).statusCode, 405);
  }
});
test('write APIs validate both origin headers and browser Fetch Metadata', async () => {
  for (const headers of [
    { origin: 'http://test.local', referer: 'https://attacker.invalid/admin' },
    { origin: 'http://test.local/path' }, { origin: 'null' },
    { origin: 'http://test.local', 'sec-fetch-site': 'cross-site' },
    { origin: 'http://test.local', 'sec-fetch-mode': 'navigate' },
  ]) assert.equal((await request(logout, {}, headers)).statusCode, 403);
  assert.equal((await request(logout, {}, { origin: undefined, referer: 'http://test.local/admin/about', 'sec-fetch-site': 'same-origin' })).statusCode, 200);
});
test('login and logout success, denial, rate-limit and method errors are private/no-store', async () => {
  const responses = [await request(login, {}), await request(logout), await request(login, {}, { origin: 'null' }), await request(logout, {}, {}, 'GET')];
  for (let i = 0; i < 6; i++) responses.push(await request(login, {}));
  assert.ok(responses.some(response => response.statusCode === 429));
  for (const response of responses) {
    assert.match(response.headers['cache-control'], /private.*no-store/);
    assert.equal(response.headers['cdn-cache-control'], 'no-store');
    assert.equal(response.headers['vercel-cdn-cache-control'], 'no-store');
  }
});
test('passwords beyond the bcrypt byte limit cannot authenticate by truncated prefix', async () => {
  for (const password of ['x'.repeat(73), 'é'.repeat(40), { '$ne': null }]) assert.equal((await request(login, { username: 'synthetic-admin', password })).statusCode, 401);
});
test('only the platform header can identify a proxy client', () => {
  const req = { headers: { 'x-forwarded-for': '192.0.2.1', 'x-vercel-forwarded-for': '192.0.2.2' }, socket: { remoteAddress: '127.0.0.1' } };
  assert.equal(requestIdentity(req), '127.0.0.1'); process.env.VERCEL = '1';
  assert.equal(requestIdentity(req), '192.0.2.2');
});
test('contact limits, escaping and trusted recipient hold without sending real email', async () => {
  const body = { visitorEmail: 'visitor@example.invalid', subject: 'A project', message: '<img src=x onerror=alert(1)>', to: 'attacker@example.invalid' };
  for (let i = 0; i < 3; i++) assert.equal((await request(contact, body)).statusCode, 200);
  assert.equal((await request(contact, body)).statusCode, 429); assert.equal(deliveries.length, 3);
  assert.deepEqual(deliveries[0].body.to, ['owner@example.invalid']);
  assert.equal(deliveries[0].body.from, 'Portfolio QA <sender@example.invalid>');
  assert.equal(deliveries[0].body.reply_to, 'visitor@example.invalid');
  assert.match(deliveries[0].body.html, /&lt;img/); assert.ok(!deliveries[0].body.html.includes('<img'));
});
test('email failures and network timeouts never claim delivery or expose provider details', async () => {
  const body = { visitorEmail: 'visitor@example.invalid', subject: 'A project', message: 'Hello' };
  for (const mode of ['reject', 'throw']) {
    deliveryMode = mode;
    const response = await request(contact, body);
    assert.equal(response.statusCode, 502); assert.equal(response.body.success, false);
    assert.ok(!response.raw.includes('private-test-provider'));
  }
});
test('email misconfiguration fails closed, honeypot is inert, and legacy key alias remains supported', async () => {
  const body = { visitorEmail: 'visitor@example.invalid', subject: 'A project', message: 'Hello' };
  process.env.EMAIL_SERVICE_API_KEY = '';
  assert.equal((await request(contact, body)).statusCode, 503);
  assert.equal(deliveries.length, 0);
  assert.equal((await request(contact, { honeypot: 'spam' })).statusCode, 200);
  assert.equal(deliveries.length, 0);
  process.env.RESEND_API_KEY = 'test-only-legacy-email-key';
  assert.equal((await request(contact, body)).statusCode, 200);
  assert.equal(deliveries.length, 1);
});

const gmail = () => Object.assign(process.env, {
  EMAIL_PROVIDER: 'gmail', GMAIL_USER: 'owner@gmail.com', GMAIL_APP_PASSWORD: 'a'.repeat(16),
  EMAIL_SERVICE_API_KEY: '', RESEND_API_KEY: '', EMAIL_FROM: '',
});

test('Gmail SMTP uses verified TLS, fixed sender/recipient, escaped content and shared contact limits', async () => {
  gmail();
  const body = { visitorEmail: 'visitor@example.invalid', subject: 'A project', message: '<img src=x onerror=alert(1)>', to: 'attacker@example.invalid', from: 'attacker@example.invalid' };
  for (let i = 0; i < 3; i++) assert.equal((await request(contact, body)).statusCode, 200);
  assert.equal((await request(contact, body)).statusCode, 429);
  assert.equal(deliveries.length, 0); assert.equal(smtpMessages.length, 3); assert.equal(smtpCloses, 3);
  assert.equal(smtpOptions.host, 'smtp.gmail.com'); assert.equal(smtpOptions.port, 465); assert.equal(smtpOptions.secure, true);
  assert.equal(smtpOptions.tls.rejectUnauthorized, true); assert.equal(smtpOptions.tls.minVersion, 'TLSv1.2');
  assert.ok(smtpOptions.connectionTimeout <= 15000 && smtpOptions.socketTimeout <= 15000);
  assert.equal(smtpOptions.disableFileAccess, true); assert.equal(smtpOptions.disableUrlAccess, true);
  assert.equal(smtpMessages[0].from, 'Portfolio Contact Form <owner@gmail.com>');
  assert.deepEqual(smtpMessages[0].to, ['owner@example.invalid']);
  assert.equal(smtpMessages[0].replyTo, body.visitorEmail);
  assert.match(smtpMessages[0].html, /&lt;img/); assert.ok(!smtpMessages[0].html.includes('<img'));
});

test('Gmail rejected recipients and SMTP errors fail without credential details and always close transport', async () => {
  gmail();
  const body = { visitorEmail: 'visitor@example.invalid', subject: 'A project', message: 'Hello' };
  for (const mode of ['reject', 'throw']) {
    deliveryMode = mode;
    const response = await request(contact, body);
    assert.equal(response.statusCode, 502); assert.equal(response.body.success, false);
    assert.ok(!response.raw.includes('private-test-smtp'));
    assert.ok(!response.raw.includes(process.env.GMAIL_APP_PASSWORD));
  }
  assert.equal(smtpCloses, 2);
});

test('Gmail missing credentials, invalid Origin and injected headers never open an SMTP transport', async () => {
  gmail();
  const body = { visitorEmail: 'visitor@example.invalid', subject: 'A project', message: 'Hello' };
  assert.equal((await request(contact, body, { origin: 'https://other.example.invalid' })).statusCode, 403);
  assert.equal((await request(contact, { ...body, subject: 'Hi\r\nBcc: other@example.invalid' })).statusCode, 400);
  process.env.GMAIL_APP_PASSWORD = '';
  assert.equal((await request(contact, body)).statusCode, 503);
  assert.equal(smtpMessages.length, 0); assert.equal(smtpOptions, undefined);
});
test('only real API entry points are deployable and private helpers cannot become routes', () => {
  const entries = ['api/portfolio.ts', 'api/send-email.ts', 'api/admin/login.ts', 'api/admin/logout.ts', 'api/admin/session.ts', 'api/admin/data.ts'];
  const sourceFiles = ['_authHelper.ts', '_dbStore.ts', '_http.ts', '_media.ts', '_portfolioMutations.ts', '_rateLimit.ts', '_serverConfig.mjs', '_serverConfig.d.mts'];
  for (const file of entries) assert.match(readFileSync(file, 'utf8'), /export default/);
  for (const file of sourceFiles) {
    assert.ok(file.startsWith('_'));
    assert.ok(!/export default/.test(readFileSync('api/admin/' + file, 'utf8')));
  }
});
test('contact rejects header injection and excessive fields before delivery', async () => {
  const valid = { visitorEmail: 'visitor@example.invalid', subject: 'Subject', message: 'Hello' };
  for (const patch of [{ subject: 'Hi\r\nBcc: other@example.invalid' }, { visitorEmail: 'bad\r\n@example.invalid' }, { message: 'x'.repeat(10001) }, { subject: 'x'.repeat(161) }]) {
    assert.equal((await request(contact, { ...valid, ...patch })).statusCode, 400);
  }
  assert.equal(deliveries.length, 0);
});
test('streamed request bodies enforce size and reject primitive JSON', async () => {
  const stream = async function* () { yield Buffer.alloc(65, 'a'); };
  await assert.rejects(readJson({ headers: { 'content-type': 'application/json' }, [Symbol.asyncIterator]: stream }, 64), { status: 413 });
  await assert.rejects(readJson({ headers: { 'content-type': 'application/json' }, body: 'null' }), { status: 400 });
});
test('unexpected errors cannot select their own public status or message', () => {
  const res = { statusCode: 0, end(value) { this.body = JSON.parse(value); } };
  apiError(res, Object.assign(new Error('private-driver-secret'), { status: 400, code: 'DRIVER_DETAIL' }));
  assert.equal(res.statusCode, 500); assert.ok(!JSON.stringify(res.body).includes('private-driver'));
});
test('deployment policy blocks inline scripts, framing, external connections and object embeds', () => {
  const config = JSON.parse(readFileSync('vercel.json', 'utf8'));
  const headers = Object.fromEntries(config.headers[0].headers.map(header => [header.key, header.value]));
  const csp = headers['Content-Security-Policy'];
  for (const directive of ["script-src 'self'", "connect-src 'self'", "object-src 'none'", "frame-ancestors 'none'", "base-uri 'none'", "form-action 'self'"]) assert.ok(csp.includes(directive));
  assert.ok(!csp.includes('unsafe-eval')); assert.ok(!/script-src[^;]*unsafe-inline/.test(csp));
  assert.equal(headers['X-Content-Type-Options'], 'nosniff'); assert.equal(headers['X-Frame-Options'], 'DENY');
});
test('password helper has no fallback, refuses command-line secrets and never echoes input', () => {
  const valid = 'synthetic-helper-password';
  const empty = spawnSync(process.execPath, ['scripts/generate-password-hash.js'], { input: '', encoding: 'utf8' });
  assert.equal(empty.status, 1); assert.equal(empty.stdout, '');
  const argument = spawnSync(process.execPath, ['scripts/generate-password-hash.js', valid], { encoding: 'utf8' });
  assert.equal(argument.status, 1); assert.ok(!argument.stderr.includes(valid));
  const generated = spawnSync(process.execPath, ['scripts/generate-password-hash.js'], { input: valid + '\n', encoding: 'utf8' });
  assert.equal(generated.status, 0); assert.ok(!generated.stdout.includes(valid));
  assert.equal(bcrypt.compareSync(valid, generated.stdout.trim().split('=')[1]), true);
});
