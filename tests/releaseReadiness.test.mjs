import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { validateReleaseConfiguration, inspectProductionStorage } from '../scripts/lib/production-readiness.mjs';
import { readEmailConfig, readMongoConfig, createValidatedMongoClient } from '../api/admin/_serverConfig.mjs';

const production = () => ({ NODE_ENV: 'production', PORTFOLIO_ENV: 'production', APP_ORIGIN: 'https://harsha-siddhartha-portfolio.vercel.app',
  MONGODB_URI: 'mongodb+srv://test-only:test-only@production.example.invalid/portfolio_production', MONGODB_DATABASE: 'portfolio_production', MONGODB_ALLOWED_HOSTS: 'production.example.invalid',
  ADMIN_USERNAME: 'test-only-admin', ADMIN_PASSWORD_HASH: '$2b$10$' + 'a'.repeat(53), SESSION_SECRET: 'test-only-release-'.repeat(4),
  EMAIL_SERVICE_API_KEY: 'test-only-email-key', EMAIL_FROM: 'Portfolio <contact@example.invalid>' });
async function validates(env = production(), version = '24.22.3') {
  const result = validateReleaseConfiguration(env, version); await result.client.close(); return result;
}
test('complete production placeholders validate without connecting or changing configuration', async () => {
  const env = production(), before = structuredClone(env);
  const { config } = await validates(env);
  assert.equal(config.environment, 'production'); assert.deepEqual(env, before);
});
test('release gate requires Node.js 24 and explicit Production environment', async () => {
  for (const version of ['20.20.2', '22.0.0', '26.0.0']) await assert.rejects(validates(production(), version), { code: 'NODE_24_REQUIRED' });
  await assert.rejects(validates({ ...production(), PORTFOLIO_ENV: 'development' }), { code: 'PRODUCTION_REQUIRED' });
});
test('all mandatory production configuration names are checked without logging values', async () => {
  for (const name of ['APP_ORIGIN', 'MONGODB_URI', 'MONGODB_DATABASE', 'MONGODB_ALLOWED_HOSTS', 'ADMIN_USERNAME', 'ADMIN_PASSWORD_HASH', 'SESSION_SECRET', 'EMAIL_SERVICE_API_KEY', 'EMAIL_FROM']) {
    await assert.rejects(validates({ ...production(), [name]: '' }));
  }
});
test('private configuration cannot be placed in browser-exposed environment names', async () => {
  for (const name of ['VITE_SESSION_SECRET', 'VITE_MONGODB_URI', 'NEXT_PUBLIC_RESEND_API_KEY', 'VITE_ADMIN_PASSWORD_HASH', 'VITE_GMAIL_APP_PASSWORD', 'NEXT_PUBLIC_GMAIL_USER']) await assert.rejects(validates({ ...production(), [name]: 'test-only-marker' }), { code: 'PUBLIC_SECRET_FORBIDDEN' });
});
test('production rejects Development cluster SRV and direct-node aliases', () => {
  for (const host of ['cluster011.qw22e2u.mongodb.net', 'ac-e26qgjj-shard-00-00.qw22e2u.mongodb.net']) assert.throws(() => readMongoConfig({ ...production(), MONGODB_ALLOWED_HOSTS: host }), { code: 'DEVELOPMENT_CLUSTER_FORBIDDEN' });
});
test('production MongoDB requires application credentials and verified TLS', () => {
  const noAuth = { ...production(), MONGODB_URI: 'mongodb+srv://production.example.invalid/portfolio_production' };
  assert.throws(() => createValidatedMongoClient(readMongoConfig(noAuth)), { code: 'DATABASE_AUTH_REQUIRED' });
});
test('production email requires a proper sender and supports the documented key alias', () => {
  const { EMAIL_SERVICE_API_KEY, ...env } = production();
  assert.equal(readEmailConfig({ ...env, RESEND_API_KEY: 'test-only-alias-key' }).from, env.EMAIL_FROM);
  for (const EMAIL_FROM of ['onboarding@resend.dev', 'Portfolio <onboarding@resend.dev>']) assert.throws(() => readEmailConfig({ ...production(), EMAIL_FROM }), { code: 'EMAIL_SENDER_REQUIRED' });
  for (const EMAIL_FROM of ['invalid', 'sender@example.invalid\r\nBcc: other@example.invalid', 'Name <sender@example.invalid', 'sender@example.invalid>']) assert.throws(() => readEmailConfig({ ...production(), EMAIL_FROM }), { code: 'INVALID_EMAIL_SENDER' });
});

test('Gmail production release validates without a Resend domain and does not modify environment', async () => {
  const env = { ...production(), EMAIL_PROVIDER: 'gmail', GMAIL_USER: 'owner@gmail.com', GMAIL_APP_PASSWORD: 'a'.repeat(16), EMAIL_FROM: '', EMAIL_SERVICE_API_KEY: '' };
  const before = structuredClone(env);
  await validates(env); assert.deepEqual(env, before);
  assert.equal(readEmailConfig(env).from, 'Portfolio Contact Form <owner@gmail.com>');
  assert.equal(readEmailConfig({ ...env, GMAIL_APP_PASSWORD: 'aaaa '.repeat(4).trim() }).appPassword, 'a'.repeat(16));
});

test('Gmail and unknown provider misconfiguration fail closed without logging the supplied values', () => {
  const env = { ...production(), EMAIL_PROVIDER: 'gmail', GMAIL_USER: 'owner@gmail.com', GMAIL_APP_PASSWORD: 'a'.repeat(16) };
  for (const bad of [{ GMAIL_USER: '' }, { GMAIL_USER: 'owner@example.invalid' }, { GMAIL_USER: 'owner@gmail.com\r\nBcc: other@example.invalid' }, { GMAIL_APP_PASSWORD: '' }, { GMAIL_APP_PASSWORD: 'test-only-invalid-app-password' }]) {
    assert.throws(() => readEmailConfig({ ...env, ...bad }), error => error.code === 'GMAIL_NOT_CONFIGURED' && !Object.values(bad).some(value => value && error.message.includes(value)));
  }
  assert.throws(() => readEmailConfig({ ...production(), EMAIL_PROVIDER: 'other' }), { code: 'INVALID_EMAIL_PROVIDER' });
});
function storage({ roles = [{ role: 'readWrite', db: 'portfolio_production' }], document = { environment: 'production', data: { contact: { email: 'owner@example.invalid' } } }, indexes = [{ key: { expiresAt: 1 }, expireAfterSeconds: 0 }] } = {}) {
  const calls = [];
  return { calls, database: {
    async command(command) { calls.push('connectionStatus'); assert.deepEqual(command, { connectionStatus: 1, showPrivileges: false }); return { authInfo: { authenticatedUserRoles: roles } }; },
    collection(name) {
      assert.ok(['portfolio', '_security_rate_limits'].includes(name));
      return {
        async findOne(filter, options) { calls.push('findOne'); assert.equal(filter._id, 'harsha_portfolio_data'); assert.equal(options.projection['data.contact.email'], 1); return document; },
        listIndexes() { calls.push('listIndexes'); return { async toArray() { return indexes; } }; },
      };
    },
  } };
}
test('storage verification checks only role, metadata and TTL prerequisites without writes', async () => {
  const { database, calls } = storage();
  const result = await inspectProductionStorage(database, { database: 'portfolio_production', environment: 'production' });
  assert.equal(result.writesPerformed, false); assert.deepEqual(calls, ['connectionStatus', 'findOne', 'listIndexes']);
});
test('storage verification rejects atlasAdmin and any cross-database or unreviewed custom role', async () => {
  for (const roles of [[{ role: 'atlasAdmin', db: 'admin' }], [{ role: 'readWriteAnyDatabase', db: 'admin' }], [{ role: 'readWrite', db: 'another_database' }], [{ role: 'customRole', db: 'admin' }], []]) {
    const { database } = storage({ roles });
    await assert.rejects(inspectProductionStorage(database, { database: 'portfolio_production', environment: 'production' }), { code: 'DATABASE_ROLE_REVIEW_REQUIRED' });
  }
});
test('storage verification rejects missing/wrong-environment content and absent counter index', async () => {
  for (const [settings, code] of [
    [{ document: null }, 'PRODUCTION_CONTENT_MISSING'],
    [{ document: { environment: 'development' } }, 'STORED_ENVIRONMENT_MISMATCH'],
    [{ document: { environment: 'production' } }, 'CONTACT_RECIPIENT_MISSING'],
    [{ indexes: [] }, 'RATE_INDEX_MISSING'],
    [{ indexes: [{ key: { expiresAt: 1 }, expireAfterSeconds: 3600 }] }, 'RATE_INDEX_MISSING'],
  ]) {
    const { database } = storage(settings);
    await assert.rejects(inspectProductionStorage(database, { database: 'portfolio_production', environment: 'production' }), { code });
  }
});
test('release command is read-only, does not read local env files, and redacts invalid URI input', () => {
  const marker = 'test-only-private-marker';
  const env = { ...process.env, ...production(), MONGODB_URI: `mongodb://${marker}:broken@` };
  const invalid = spawnSync(process.execPath, ['scripts/check-release.mjs'], { env, encoding: 'utf8' });
  assert.equal(invalid.status, 1); assert.ok(!invalid.stderr.includes(marker));
  const empty = spawnSync(process.execPath, ['scripts/check-release.mjs'], { env: { ...env, MONGODB_URI: '' }, encoding: 'utf8' });
  assert.equal(empty.status, 1); assert.match(empty.stderr, /DATABASE_NOT_CONFIGURED/);
  const valid = spawnSync(process.execPath, ['scripts/check-release.mjs'], { env: { ...process.env, ...production() }, encoding: 'utf8' });
  assert.equal(valid.status, 0); assert.match(valid.stdout, /No database connection/);
});
test('Vercel build is gated, Node.js is pinned, and only six public function files can deploy', () => {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  const config = JSON.parse(readFileSync('vercel.json', 'utf8'));
  assert.equal(pkg.engines.node, '24.x'); assert.equal(readFileSync('.nvmrc', 'utf8').trim(), '24');
  assert.equal(config.installCommand, 'npm ci --include=dev');
  assert.equal(config.buildCommand, 'npm run check:release && npm run build'); assert.equal(config.outputDirectory, 'dist');
  const deployable = readdirSync('api', { recursive: true }).filter(path => /\.[cm]?[jt]s$/.test(path) && !path.split(/[\\/]/).at(-1).startsWith('_') && !path.endsWith('.d.ts')).map(path => path.replaceAll('\\', '/')).sort();
  assert.deepEqual(deployable, ['admin/data.ts', 'admin/login.ts', 'admin/logout.ts', 'admin/session.ts', 'portfolio.ts', 'send-email.ts']);
});
