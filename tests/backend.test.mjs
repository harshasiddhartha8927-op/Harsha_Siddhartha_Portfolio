import test, { after, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { MongoClient } from 'mongodb';
import jwt from 'jsonwebtoken';
import dns from 'node:dns';
import sharp from 'sharp';

// Test-only in-memory Mongo transport. Never load .env or connect to Atlas.
Object.assign(process.env, { NODE_ENV: 'development', PORTFOLIO_ENV: 'development',
  MONGODB_URI: 'mongodb+srv://test-only:test-only@cluster011.qw22e2u.mongodb.net/portfolio_db',
  MONGODB_DATABASE: 'portfolio_db', MONGODB_ALLOWED_HOSTS: 'cluster011.qw22e2u.mongodb.net',
  DEV_DNS_SERVERS: '1.1.1.1,1.0.0.1',
  ADMIN_USERNAME: 'contract-test', ADMIN_PASSWORD_HASH: '$2b$10$' + 'a'.repeat(53), SESSION_SECRET: 'contract-test-only-'.repeat(4),
});
let document = null, writes = 0, failDatabase = false, connections = 0;
const copy = value => value == null ? null : structuredClone(value);
const collection = {
  async findOne(filter) {
    if (failDatabase) throw new Error('test-only secret driver detail');
    assert.equal(filter._id, 'harsha_portfolio_data'); return copy(document);
  },
  async insertOne(value, options) {
    assert.equal(options.writeConcern.w, 'majority');
    document = copy(value); writes++; return { acknowledged: true };
  },
  async findOneAndUpdate(filter, update, options) {
    assert.equal(options.writeConcern.w, 'majority');
    if (typeof filter.revision === 'object' ? document.revision !== undefined : document.revision !== filter.revision) return null;
    for (const [key, value] of Object.entries(update.$set)) {
      if (key.startsWith('data.')) document.data[key.slice(5)] = copy(value);
      else document[key] = copy(value);
    }
    document.revision = (document.revision || 0) + update.$inc.revision;
    writes++; return copy(document);
  },
};
mock.method(MongoClient.prototype, 'connect', async function () {
  assert.deepEqual(dns.getServers(), ['1.1.1.1', '1.0.0.1']); // Configured before MongoDB starts SRV discovery.
  assert.equal(this.options.srvHost, 'cluster011.qw22e2u.mongodb.net');
  assert.equal(this.options.lookup, undefined); // Keep native discovery/socket lookup; no monkey patches.
  connections++; return this;
});
mock.method(MongoClient.prototype, 'db', function (name) {
  assert.equal(name, 'portfolio_db');
  return { collection(name) { assert.equal(name, 'portfolio'); return collection; } };
});

const { default: admin } = await import('../scratch/test-server/api/admin/data.js');
const { default: publicApi } = await import('../scratch/test-server/api/portfolio.js');
const { createSessionToken, verifySessionToken } = await import('../scratch/test-server/api/admin/_authHelper.js');
const { parseMutation, applyMutation } = await import('../scratch/test-server/api/admin/_portfolioMutations.js');
const { emptyPortfolio } = await import('../scratch/test-server/src/data/portfolioData.js');
const token = createSessionToken(process.env.ADMIN_USERNAME);
async function request(handler, method = 'GET', body, options = {}) {
  const headers = { host: 'test.local', 'content-type': 'application/json', origin: 'http://test.local',
    ...(options.auth === false ? {} : { cookie: `admin_session=${token}` }), ...options.headers };
  const res = { statusCode: 200, headers: {}, setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    end(value = '') { this.raw = value; this.body = value ? JSON.parse(value) : null; } };
  await handler({ method, headers, body }, res); return res;
}
const mutate = (section, action, data, id) => request(admin, action === 'delete' ? 'DELETE' : action === 'create' ? 'POST' : 'PATCH', { section, action, data, id });
beforeEach(() => { document = null; writes = 0; failDatabase = false; });
after(() => mock.restoreAll());

test('empty public reads do not seed or create a document', async () => {
  const res = await request(publicApi); assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.data, emptyPortfolio()); assert.equal(writes, 0); assert.equal(document, null);
  assert.match(res.headers['cache-control'], /no-store/);
});
test('admin About, Hero and Education updates are read by public API', async () => {
  const values = { name: 'Contract test', title: 'Engineer', bio: 'Updated bio', education: 'Updated education', subtitle: 'Updated hero' };
  const save = await mutate('about', 'update', values); assert.equal(save.statusCode, 200);
  const read = await request(publicApi); for (const [key, value] of Object.entries(values)) assert.equal(read.body.data.about[key], value);
  assert.equal(document.environment, 'development'); assert.equal(document._id, 'harsha_portfolio_data');
});
test('project create, edit, delete and repeated reads use confirmed database state', async () => {
  const created = await mutate('projects', 'create', { name: 'Temporary contract project', category: 'Web', shortDescription: 'Temporary', status: 'published' });
  assert.equal(created.statusCode, 200); const project = created.body.data.projects[0];
  assert.match(project.id, /^proj-/);
  assert.equal((await request(publicApi)).body.data.projects[0].name, project.name);
  assert.equal((await mutate('projects', 'update', { name: 'Edited contract project' }, project.id)).statusCode, 200);
  assert.equal((await request(publicApi)).body.data.projects[0].name, 'Edited contract project');
  assert.equal((await request(admin)).body.data.projects[0].name, 'Edited contract project');
  assert.equal((await mutate('projects', 'delete', undefined, project.id)).statusCode, 200);
  assert.deepEqual((await request(publicApi)).body.data.projects, []);
});
test('draft projects and services never appear in public responses', async () => {
  await mutate('projects', 'create', { name: 'Draft test', category: 'Web', shortDescription: 'Private draft' });
  await mutate('services', 'create', { name: 'Draft service', description: 'Private draft', status: 'draft' });
  const read = await request(publicApi); assert.deepEqual(read.body.data.projects, []); assert.deepEqual(read.body.data.services, []);
  assert.equal((await request(admin)).body.data.projects.length, 1);
});
test('public responses only include explicitly published fields, including nested fields', async () => {
  await mutate('projects', 'create', { name: 'Published test', category: 'Web', shortDescription: 'Public', status: 'published' });
  document.data.projects[0].internalNotes = 'private-test-note';
  document.data.projects[0].technologies.internalToken = 'private-test-token';
  document.data.projects[0].technologies.frontend = ['React', { internalSecret: 'private-test-secret' }];
  document.data.projects[0].story = { problem: { internalSecret: 'private-test-secret' }, features: ['Feature', { internalSecret: 'private-test-secret' }] };
  await mutate('skills', 'create', { name: 'Skill', category: 'AI' });
  document.data.skills[0].privateMetadata = 'private-test-metadata';
  const read = await request(publicApi);
  assert.ok(!read.raw.includes('private-test'));
  assert.deepEqual(read.body.data.projects[0].technologies.frontend, ['React']);
  assert.deepEqual(read.body.data.projects[0].story.features, ['Feature']);
  assert.equal((await request(admin)).body.data.projects[0].internalNotes, 'private-test-note');
});
test('unknown publication states are private while legacy services stay visible', async () => {
  await mutate('services', 'create', { name: 'Service', description: 'Description' });
  delete document.data.services[0].status;
  assert.equal((await request(publicApi)).body.data.services.length, 1);
  for (const status of ['archived', 'private', '', null]) {
    document.data.services[0].status = status;
    assert.deepEqual((await request(publicApi)).body.data.services, []);
  }
});
test('Skills CRUD is synchronized', async () => {
  const created = await mutate('skills', 'create', { name: 'Contract skill', category: 'Backend' });
  const id = created.body.data.skills[0].id;
  await mutate('skills', 'update', { level: 'Advanced' }, id);
  assert.equal((await request(publicApi)).body.data.skills[0].level, 'Advanced');
  await mutate('skills', 'delete', undefined, id); assert.deepEqual((await request(publicApi)).body.data.skills, []);
});
test('Services CRUD and publication changes are synchronized', async () => {
  const created = await mutate('services', 'create', { name: 'Contract service', description: 'Description', tags: ['tag'] });
  const id = created.body.data.services[0].id;
  await mutate('services', 'update', { description: 'Edited', tags: [], detailedDescription: '' }, id);
  assert.equal((await request(publicApi)).body.data.services[0].description, 'Edited');
  await mutate('services', 'toggleStatus', undefined, id); assert.deepEqual((await request(publicApi)).body.data.services, []);
  await mutate('services', 'delete', undefined, id); assert.deepEqual((await request(admin)).body.data.services, []);
});
test('Contact and all social links use the same stored values', async () => {
  const contact = { email: 'contract@example.invalid', github: 'https://example.invalid/github', linkedin: 'https://example.invalid/linkedin', twitter: '' };
  assert.equal((await mutate('contact', 'update', contact)).statusCode, 200);
  assert.deepEqual((await request(publicApi)).body.data.contact, contact);
});
test('revision ETags change after saves and unchanged reads return 304', async () => {
  const before = await request(publicApi); await mutate('about', 'update', { bio: 'Changed' });
  const after = await request(publicApi, 'GET', undefined, { headers: { 'if-none-match': before.headers.etag } });
  assert.equal(after.statusCode, 200); assert.notEqual(after.headers.etag, before.headers.etag);
  assert.equal((await request(publicApi, 'GET', undefined, { headers: { 'if-none-match': after.headers.etag } })).statusCode, 304);
});
test('concurrent changes preserve both sections', async () => {
  await mutate('about', 'update', { name: 'Initial' });
  const results = await Promise.all([mutate('about', 'update', { bio: 'Concurrent bio' }), mutate('contact', 'update', { email: 'concurrent@example.invalid' })]);
  assert.ok(results.every(result => result.statusCode === 200));
  const read = await request(publicApi); assert.equal(read.body.data.about.bio, 'Concurrent bio'); assert.equal(read.body.data.contact.email, 'concurrent@example.invalid');
});
test('public endpoint rejects writes and admin requires authorization', async () => {
  assert.equal((await request(publicApi, 'POST', {})).statusCode, 405);
  for (const method of ['GET', 'POST', 'PATCH', 'DELETE']) assert.equal((await request(admin, method, {}, { auth: false })).statusCode, 401);
  const visitor = jwt.sign({ username: process.env.ADMIN_USERNAME, role: 'visitor' }, process.env.SESSION_SECRET);
  assert.equal(verifySessionToken(visitor), null); assert.equal(verifySessionToken('invalid'), null); assert.equal(writes, 0);
});
test('foreign origins cannot write even with admin cookie', async () => {
  const res = await request(admin, 'PATCH', { section: 'about', action: 'update', data: { bio: 'Bad' } }, { headers: { origin: 'https://other.invalid' } });
  assert.equal(res.statusCode, 403); assert.equal(writes, 0);
});

test('missing, opaque, cross-site and spoofed forwarded origins cannot write', async () => {
  for (const headers of [
    { origin: undefined }, { origin: 'null' },
    { origin: 'https://test.local' },
    { origin: 'http://test.local', 'sec-fetch-site': 'same-site' },
    { origin: 'https://attacker.invalid', 'x-forwarded-host': 'attacker.invalid' },
  ]) {
    const res = await request(admin, 'PATCH', { section: 'about', action: 'update', data: { bio: 'Bad' } }, { headers });
    assert.equal(res.statusCode, 403);
  }
  assert.equal(writes, 0);
  const allowed = await request(admin, 'PATCH', { section: 'about', action: 'update', data: { bio: 'Allowed' } }, { headers: { origin: undefined, referer: 'http://test.local/admin/about' } });
  assert.equal(allowed.statusCode, 200);
});

test('parsed and raw JSON primitives, deceptive content types and large bodies fail safely', async () => {
  for (const body of ['null', '[]', '42', '"text"', '{bad-json', null, []]) {
    assert.equal((await request(admin, 'PATCH', body)).statusCode, 400);
  }
  assert.equal((await request(admin, 'PATCH', {}, { headers: { 'content-type': 'application/jsonp' } })).statusCode, 415);
  assert.equal((await request(admin, 'PATCH', {}, { headers: { 'content-length': String(5 * 1024 * 1024) } })).statusCode, 413);
  assert.equal(writes, 0);
});

test('tampered, expired, wrong audience and wrong identity sessions cannot reach data', async () => {
  for (const claims of [
    { username: process.env.ADMIN_USERNAME, role: 'visitor' },
    { username: 'another-account', role: 'admin' },
    { username: process.env.ADMIN_USERNAME, role: 'admin', exp: 1 },
  ]) {
    const forged = jwt.sign(claims, process.env.SESSION_SECRET, { issuer: 'portfolio-admin', audience: 'portfolio-admin' });
    assert.equal((await request(admin, 'GET', undefined, { headers: { cookie: `admin_session=${forged}` } })).statusCode, 401);
  }
  for (const cookie of [`admin_session=${token.slice(0, -12)}tampered`, `admin_session=${jwt.sign({ username: process.env.ADMIN_USERNAME, role: 'admin' }, process.env.SESSION_SECRET)}`, 'admin_session=invalid']) {
    assert.equal((await request(admin, 'GET', undefined, { headers: { cookie } })).statusCode, 401);
  }
  assert.equal(writes, 0);
});

test('invalid or disguised image uploads never write; valid images are re-encoded', async () => {
  for (const avatarUrl of [
    'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString('base64'),
    'data:image/png;base64,' + Buffer.from('ordinary text file').toString('base64'),
    'javascript:alert(1)', '//untrusted.invalid/image.png', 'http://untrusted.invalid/image.png',
  ]) assert.equal((await mutate('about', 'update', { avatarUrl })).statusCode, 400);
  const tooBig = 'data:image/png;base64,' + Buffer.alloc(2 * 1024 * 1024 + 1).toString('base64');
  assert.ok((await mutate('about', 'update', { avatarUrl: tooBig })).statusCode >= 400);
  const dimensions = await sharp({ create: { width: 8193, height: 1, channels: 3, background: 'red' } }).png().toBuffer();
  assert.equal((await mutate('about', 'update', { avatarUrl: `data:image/png;base64,${dimensions.toString('base64')}` })).statusCode, 400);
  assert.equal(writes, 0);
  const image = await sharp({ create: { width: 3, height: 3, channels: 4, background: '#ff000080' } }).png().toBuffer();
  const disguised = `data:image/jpeg;base64,${image.toString('base64')}`;
  assert.equal((await mutate('about', 'update', { avatarUrl: disguised })).statusCode, 400);
  const saved = await mutate('about', 'update', { avatarUrl: `data:image/png;base64,${image.toString('base64')}` });
  assert.equal(saved.statusCode, 200); assert.match(saved.body.data.about.avatarUrl, /^data:image\/webp;base64,/);
  const metadata = await sharp(Buffer.from(saved.body.data.about.avatarUrl.split(',')[1], 'base64')).metadata();
  assert.equal(metadata.format, 'webp'); assert.equal(metadata.width, 3);
});

test('unsafe legacy links are stripped on read and markup stays text', async () => {
  const name = '<img src=x onerror=alert(1)>';
  await mutate('about', 'update', { name });
  document.data.contact.github = 'javascript:alert(1)';
  document.data.about.avatarUrl = 'data:image/svg+xml;base64,PHN2Zy8+';
  const read = await request(publicApi);
  assert.equal(read.body.data.about.name, name);
  assert.equal(read.body.data.contact.github, ''); assert.equal(read.body.data.about.avatarUrl, '');
});
test('JPEG and WebP image uploads preserve dimensions and remove metadata', async () => {
  for (const format of ['jpeg', 'webp']) {
    const pipeline = sharp({ create: { width: 8, height: 6, channels: 3, background: '#12ab34' } }).withMetadata();
    const input = await pipeline[format]().toBuffer();
    const result = await mutate('about', 'update', { avatarUrl: `data:image/${format};base64,${input.toString('base64')}` });
    assert.equal(result.statusCode, 200);
    const output = await sharp(Buffer.from(result.body.data.about.avatarUrl.split(',')[1], 'base64')).metadata();
    assert.equal(output.format, 'webp'); assert.equal(output.width, 8); assert.equal(output.height, 6);
    assert.equal(output.exif, undefined); assert.equal(output.icc, undefined);
  }
});
test('invalid IDs, injected fields and unsafe links fail without writes', async () => {
  assert.equal((await mutate('projects', 'delete', undefined, 'missing')).statusCode, 404);
  for (const command of [
    { section: 'about', action: 'update', data: { '$set': 'bad' } },
    { section: 'projects', action: 'update', id: 'x', data: { id: 'replace-id' } },
    { section: 'contact', action: 'update', data: { github: 'javascript:alert(1)' } },
  ]) assert.equal((await request(admin, 'PATCH', command)).statusCode, 400);
  assert.equal(writes, 0);
});
test('database failures never report successful saves or leak driver details', async () => {
  failDatabase = true;
  const save = await mutate('about', 'update', { bio: 'Unsaved' }); const read = await request(publicApi);
  assert.equal(save.statusCode, 503); assert.equal(save.body.success, false); assert.equal(read.statusCode, 503);
  assert.ok(!save.raw.includes('secret')); assert.ok(!read.raw.includes('secret')); assert.equal(writes, 0);
});
test('wrong stored environment blocks reads and writes', async () => {
  document = { _id: 'harsha_portfolio_data', data: emptyPortfolio(), environment: 'production' };
  const save = await mutate('about', 'update', { bio: 'Bad' }); assert.equal(save.statusCode, 503);
  assert.equal(save.body.code, 'STORED_ENVIRONMENT_MISMATCH'); assert.equal(writes, 0);
});
test('native Mongo connection is reused', () => assert.equal(connections, 1));
test('mutations preserve immutable IDs and unrelated data', () => {
  const current = emptyPortfolio(); const next = applyMutation(current, parseMutation({ section: 'skills', action: 'create', data: { name: 'Skill', category: 'AI' } }));
  assert.deepEqual(current.skills, []); assert.equal(next.skills.length, 1); assert.deepEqual(next.about, current.about);
});
