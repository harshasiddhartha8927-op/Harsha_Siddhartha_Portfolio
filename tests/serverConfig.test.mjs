import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import dns from 'node:dns';
import { readAuthConfig, readAppOrigin, readMongoConfig, createValidatedMongoClient, validateServerEnvironment, assertStoredEnvironment, readDevelopmentDnsServers, configureDevelopmentDns, ConfigurationError, DEVELOPMENT_TARGET } from '../api/admin/_serverConfig.mjs';

// Parser-only fixtures: no test in this file connects to a database.
const development = () => ({ NODE_ENV: 'development', PORTFOLIO_ENV: 'development',
  MONGODB_URI: `mongodb+srv://test-only:test-only@${DEVELOPMENT_TARGET.host}/portfolio_db`,
  MONGODB_DATABASE: 'portfolio_db', MONGODB_ALLOWED_HOSTS: DEVELOPMENT_TARGET.host,
  ADMIN_USERNAME: 'test-only', ADMIN_PASSWORD_HASH: '$2b$10$' + 'a'.repeat(53), SESSION_SECRET: 'test-only-'.repeat(5),
});
const production = () => ({ ...development(), NODE_ENV: 'production', PORTFOLIO_ENV: 'production',
  APP_ORIGIN: 'https://portfolio.example.invalid',
  MONGODB_URI: 'mongodb+srv://test-only:test-only@production.example.invalid/portfolio_production',
  MONGODB_DATABASE: 'portfolio_production', MONGODB_ALLOWED_HOSTS: 'production.example.invalid',
});
const rejects = (env, code) => assert.throws(() => {
  const config = readMongoConfig(env); createValidatedMongoClient(config);
}, error => error instanceof ConfigurationError && error.code === code);

test('confirmed Development target validates without connecting', async () => {
  const { config, client } = validateServerEnvironment(development());
  assert.equal(config.database, 'portfolio_db');
  assert.equal(client.options.srvHost, DEVELOPMENT_TARGET.host);
  await client.close();
});
test('future Production target validates without connecting', async () => {
  const { config, client } = validateServerEnvironment(production());
  assert.equal(config.environment, 'production'); await client.close();
});
test('missing URI fails closed without DATABASE_URL fallback', () => rejects({ ...development(), MONGODB_URI: '', DATABASE_URL: development().MONGODB_URI }, 'DATABASE_NOT_CONFIGURED'));
test('password placeholder is rejected', () => rejects({ ...development(), MONGODB_URI: development().MONGODB_URI.replace('test-only:test-only', 'test-only:<password>') }, 'INVALID_MONGODB_URI'));
test('explicit environment marker must match', () => rejects({ ...development(), PORTFOLIO_ENV: 'production' }, 'ENVIRONMENT_MISMATCH'));
test('database selection is required', () => rejects({ ...development(), MONGODB_DATABASE: '' }, 'INVALID_DATABASE'));
test('Development cannot use another database', () => rejects({ ...development(), MONGODB_DATABASE: 'other' }, 'DEVELOPMENT_TARGET_MISMATCH'));
test('Development cannot allow another cluster', () => rejects({ ...development(), MONGODB_ALLOWED_HOSTS: 'other.example.invalid' }, 'DEVELOPMENT_TARGET_MISMATCH'));
test('URI hostname must match the pinned host', () => rejects({ ...development(), MONGODB_URI: 'mongodb+srv://test-only:test-only@other.example.invalid/portfolio_db' }, 'CLUSTER_MISMATCH'));
test('URI database path cannot contradict explicit database', () => rejects({ ...development(), MONGODB_URI: development().MONGODB_URI.replace('/portfolio_db', '/other') }, 'DATABASE_MISMATCH'));
test('pathless URI uses explicit database rather than driver default', async () => {
  const config = readMongoConfig({ ...development(), MONGODB_URI: development().MONGODB_URI.replace('/portfolio_db', '/') });
  const client = createValidatedMongoClient(config); assert.equal(config.database, 'portfolio_db'); await client.close();
});
test('Production rejects Development allowlist', () => rejects({ ...production(), MONGODB_ALLOWED_HOSTS: DEVELOPMENT_TARGET.host }, 'DEVELOPMENT_CLUSTER_FORBIDDEN'));
test('Production rejects Development URI even with different allowlist', () => rejects({ ...production(), MONGODB_URI: development().MONGODB_URI }, 'CLUSTER_MISMATCH'));
test('Production cannot disable TLS', () => rejects({ ...production(), MONGODB_URI: production().MONGODB_URI + '?tls=false' }, 'TLS_REQUIRED'));
test('Production cannot disable TLS certificate or hostname verification', () => {
  for (const option of ['tlsInsecure=true', 'tlsAllowInvalidCertificates=true', 'tlsAllowInvalidHostnames=true']) rejects({ ...production(), MONGODB_URI: production().MONGODB_URI + '?' + option }, 'TLS_REQUIRED');
});
test('Production requires an exact configured HTTPS origin', () => {
  for (const APP_ORIGIN of ['', 'http://portfolio.example.invalid', 'https://portfolio.example.invalid/', 'https://portfolio.example.invalid/path', 'https://user:pass@portfolio.example.invalid']) {
    assert.throws(() => readAppOrigin({ ...production(), APP_ORIGIN }), { code: 'ORIGIN_NOT_CONFIGURED' });
  }
  assert.equal(readAppOrigin(production()), 'https://portfolio.example.invalid');
});
test('weak or excessive bcrypt costs are rejected', () => {
  for (const cost of ['04', '09', '15', '31']) assert.throws(() => readAuthConfig({ ...development(), ADMIN_PASSWORD_HASH: '$2b$' + cost + '$' + 'a'.repeat(53) }), { code: 'AUTH_NOT_CONFIGURED' });
});
test('Production cannot select default test database', () => rejects({ ...production(), MONGODB_DATABASE: 'test' }, 'UNSAFE_DATABASE'));
test('stored environment marker blocks wrong-environment writes', () => {
  assert.throws(() => assertStoredEnvironment({ environment: 'development' }, 'production'), { code: 'STORED_ENVIRONMENT_MISMATCH' });
  assert.doesNotThrow(() => assertStoredEnvironment(null, 'development'));
});
test('required admin configuration has no hardcoded fallback', () => assert.throws(() => validateServerEnvironment({ ...development(), SESSION_SECRET: '' }), { code: 'AUTH_NOT_CONFIGURED' }));
test('invalid URI errors never include input credentials', () => {
  const marker = 'private-test-marker';
  try { createValidatedMongoClient({ ...readMongoConfig(development()), uri: `mongodb://${marker}:broken@` }); assert.fail(); }
  catch (error) { assert.equal(error.code, 'INVALID_MONGODB_URI'); assert.ok(!error.message.includes(marker)); }
});
test('Production preflight never reads the local .env', () => {
  const env = { ...process.env, NODE_ENV: 'production', PORTFOLIO_ENV: 'production', MONGODB_URI: '', DATABASE_URL: development().MONGODB_URI };
  const result = spawnSync(process.execPath, ['scripts/check-env.mjs', '--production'], { env, encoding: 'utf8' });
  assert.equal(result.status, 1); assert.match(result.stderr, /DATABASE_NOT_CONFIGURED/);
  assert.ok(!result.stderr.includes('mongodb'));
});

test('Development DNS is opt-in and validates IPs without changing the resolver', async () => {
  const before = dns.getServers();
  assert.deepEqual(readDevelopmentDnsServers(development()), []);
  const { config, client } = validateServerEnvironment({ ...development(), DEV_DNS_SERVERS: ' 1.1.1.1,1.0.0.1,1.1.1.1 ' });
  assert.deepEqual(config.developmentDnsServers, ['1.1.1.1', '1.0.0.1']);
  assert.deepEqual(dns.getServers(), before); // Preflight/parser checks stay side-effect free.
  await client.close();
});
test('malformed DNS settings fail closed without logging input', () => {
  for (const setting of ['localhost', 'https://1.1.1.1', '1.1.1.1,', '*', '1.1.1.999']) {
    assert.throws(() => readMongoConfig({ ...development(), DEV_DNS_SERVERS: setting }), { code: 'INVALID_DEVELOPMENT_DNS' });
  }
});
test('configured Development DNS applies once before subsequent use', () => {
  const config = readMongoConfig({ ...development(), DEV_DNS_SERVERS: '8.8.8.8,8.8.4.4' });
  let current = ['127.0.0.1'], changes = 0;
  const resolver = { getServers: () => current, setServers: servers => { current = [...servers]; changes++; } };
  assert.equal(configureDevelopmentDns(config, resolver), true);
  assert.deepEqual(current, ['8.8.8.8', '8.8.4.4']);
  assert.equal(configureDevelopmentDns(config, resolver), false);
  assert.equal(changes, 1);
});
test('unset Development DNS leaves native resolution untouched', () => {
  const unexpected = () => assert.fail('Native DNS should not be accessed or changed');
  assert.equal(configureDevelopmentDns(readMongoConfig(development()), { getServers: unexpected, setServers: unexpected }), false);
});
test('Production ignores local DNS settings and never changes its resolver', async () => {
  const { config, client } = validateServerEnvironment({ ...production(), DEV_DNS_SERVERS: 'even-an-invalid-local-value-is-ignored' });
  assert.deepEqual(config.developmentDnsServers, []);
  const unexpected = () => assert.fail('Production must not access the Development resolver hook');
  // Also protect against a hand-built config accidentally retaining local servers.
  assert.equal(configureDevelopmentDns({ ...config, developmentDnsServers: ['1.1.1.1'] }, { getServers: unexpected, setServers: unexpected }), false);
  assert.equal(client.options.lookup, undefined);
  await client.close();
});
test('environment mismatch cannot enable a Development DNS override', () => {
  assert.deepEqual(readDevelopmentDnsServers({ ...development(), PORTFOLIO_ENV: 'production', DEV_DNS_SERVERS: '1.1.1.1' }), []);
});
test('DNS setup errors are redacted and do not silently choose another server', () => {
  const config = readMongoConfig({ ...development(), DEV_DNS_SERVERS: '1.1.1.1' });
  assert.throws(() => configureDevelopmentDns(config, { getServers: () => ['127.0.0.1'], setServers: () => { throw new Error('internal private detail'); } }), error => error.code === 'DEVELOPMENT_DNS_FAILED' && !error.message.includes('private'));
});
