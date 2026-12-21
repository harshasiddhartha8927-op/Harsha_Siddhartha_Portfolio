import { loadEnv } from 'vite';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { validateServerEnvironment, ConfigurationError } from '../api/admin/_serverConfig.mjs';

// Development only. Never load local files or run CRUD when invoked in Production.
let closeConnection, admin, publicApi, token, original;
let activeCheck = 'Development environment validation';
const marker = `portfolio-verification-${randomUUID()}`;
const temporaryItems = [];
const changed = new Map();
const check = (condition, label) => { activeCheck = label; if (!condition) throw new Error('Verification failed'); };
async function call(handler, method = 'GET', body) {
  const res = { statusCode: 200, setHeader() {}, end(value = '') { this.body = value ? JSON.parse(value) : null; } };
  await handler({ method, body, headers: { host: 'localhost', origin: 'http://localhost', 'content-type': 'application/json', cookie: `admin_session=${token}` } }, res);
  check(res.statusCode === 200 && res.body?.success === true, activeCheck);
  return res.body;
}
const write = (section, action, data, id) => call(admin, action === 'delete' ? 'DELETE' : action === 'create' ? 'POST' : 'PATCH', { section, action, data, id });
async function verifyFields(section, values) {
  activeCheck = `${section} persistence`;
  await write(section, 'update', values);
  changed.set(section, values);
  const read = await call(publicApi);
  for (const [key, value] of Object.entries(values)) check(isDeepStrictEqual(read.data[section][key], value), `${section}.${key} public synchronization`);
  console.log(`PASS: ${section} saved and retrieved through the public API.`);
}
async function verifyItem(section, values) {
  activeCheck = `${section} create`;
  const saved = await write(section, 'create', values);
  const item = saved.data[section].find(item => item.name === values.name);
  check(Boolean(item), activeCheck);
  const entry = { section, id: item.id }; temporaryItems.push(entry);
  check((await call(publicApi)).data[section].some(value => value.id === item.id), `${section} public create`);
  const name = `${marker}-${section}-edited`;
  activeCheck = `${section} update`; await write(section, 'update', { name }, item.id);
  check((await call(publicApi)).data[section].some(value => value.id === item.id && value.name === name), `${section} public update`);
  check((await call(admin)).data[section].some(value => value.id === item.id && value.name === name), `${section} fresh admin read`);
  activeCheck = `${section} delete`; await write(section, 'delete', undefined, item.id);
  temporaryItems.splice(temporaryItems.indexOf(entry), 1);
  check(!(await call(publicApi)).data[section].some(value => value.id === item.id), `${section} public delete`);
  console.log(`PASS: ${section} create, update, delete and fresh API reads.`);
}

try {
  if (process.env.NODE_ENV === 'production') throw new ConfigurationError('DEVELOPMENT_ONLY', 'This verification command is Development only.');
  const environment = { ...loadEnv('development', process.cwd(), ''), ...process.env };
  if (environment.NODE_ENV !== 'development') throw new ConfigurationError('DEVELOPMENT_ONLY', 'This verification command requires Development settings.');
  const { client } = validateServerEnvironment(environment); await client.close();
  Object.assign(process.env, environment);
  const store = await import('../scratch/test-server/api/admin/_dbStore.js'); closeConnection = store.closePortfolioConnection;
  admin = (await import('../scratch/test-server/api/admin/data.js')).default;
  publicApi = (await import('../scratch/test-server/api/portfolio.js')).default;
  const auth = await import('../scratch/test-server/api/admin/_authHelper.js');
  token = auth.createSessionToken(environment.ADMIN_USERNAME);
  activeCheck = 'Atlas connection and existing portfolio read';
  original = (await call(admin)).data;
  await call(publicApi);
  console.log('PASS: connected to Development Cluster011 / portfolio_db. Admin and public reads succeeded.');
  if (process.argv.includes('--crud')) {
    // Use --items-only when checking connectivity without touching existing
    // About/Contact fields. Only newly created, uniquely named items are edited.
    if (!process.argv.includes('--items-only')) {
      await verifyFields('about', { bio: marker, title: `${marker}-hero`, education: `${marker}-education` });
      await verifyFields('contact', { email: `${marker}@example.invalid`, github: 'https://example.invalid/github', linkedin: 'https://example.invalid/linkedin', twitter: 'https://example.invalid/social' });
    }
    await verifyItem('projects', { name: `${marker}-projects`, category: 'Verification', shortDescription: 'Temporary Development persistence check', status: 'published' });
    await verifyItem('skills', { name: `${marker}-skills`, category: 'Backend' });
    await verifyItem('services', { name: `${marker}-services`, description: 'Temporary Development persistence check', status: 'published' });
  } else console.log('Read-only check completed. Add --crud to test temporary writes and automatic cleanup.');
} catch (error) {
  process.exitCode = 1;
  console.error(error instanceof ConfigurationError ? `[${error.code}] ${error.message}` : `FAIL: ${activeCheck}. No credentials or driver details were logged.`);
} finally {
  if (original && admin) {
    try {
      for (const entry of temporaryItems) await write(entry.section, 'delete', undefined, entry.id);
      for (const [section, values] of changed) {
        const latest = (await call(admin)).data[section];
        check(Object.entries(values).every(([key, value]) => isDeepStrictEqual(latest[key], value)), 'No concurrent edit before restoration');
        const restore = Object.fromEntries(Object.keys(values).map(key => [key, original[section][key]]));
        await write(section, 'update', restore);
      }
      if (process.argv.includes('--crud')) {
        const restored = (await call(admin)).data;
        check(isDeepStrictEqual(restored, original), 'original content restored after verification');
        console.log('PASS: original content restored; no temporary verification content remains.');
      }
    } catch {
      process.exitCode = 1;
      console.error(`Cleanup needs review. Inspect only temporary content matching ${marker}; concurrent edits were not overwritten.`);
    }
  }
  await closeConnection?.().catch(() => {});
}
