import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyDeployment } from '../scripts/lib/deployment-verification.mjs';

const headers = { 'content-security-policy': "default-src 'none'; script-src 'self'; object-src 'none'; frame-ancestors 'none'", 'strict-transport-security': 'max-age=31536000', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer', 'permissions-policy': 'camera=()', 'cross-origin-opener-policy': 'same-origin', 'cache-control': 'private, no-store' };
function transport({ broken = '', historicalAccepted = false } = {}) {
  const requests = [];
  return { requests, fetchImpl: async (url, options) => {
    requests.push({ url, method: options.method }); assert.equal(options.method, 'GET');
    const path = new URL(url).pathname;
    const responseHeaders = { ...headers }; if (broken === 'csp') delete responseHeaders['content-security-policy'];
    if (path.includes('authHelper')) return new Response('', { status: broken === 'utility' ? 500 : 404, headers: responseHeaders });
    if (path.endsWith('/data')) return Response.json(broken === 'auth' ? { data: { private: 'test-only-marker' } } : { success: false }, { status: broken === 'auth' ? 200 : 401, headers: responseHeaders });
    if (path.endsWith('/session')) return Response.json({ authenticated: Boolean(options.headers.Cookie && historicalAccepted) }, { headers: responseHeaders });
    if (path === '/api/portfolio') return Response.json({ success: true, data: { projects: [{ status: broken === 'draft' ? 'draft' : 'published' }], services: [] } }, { headers: responseHeaders });
    return new Response('<!doctype html>', { headers: responseHeaders });
  } };
}
test('post-deployment verifier accepts the hardened contract and performs GET requests only', async () => {
  const { fetchImpl, requests } = transport();
  const result = await verifyDeployment('https://portfolio.example.invalid', { fetchImpl, historicalToken: 'test-only-token' });
  assert.equal(result.pass, true); assert.ok(requests.length <= 10);
  assert.ok(!JSON.stringify(result).includes('test-only-token'));
});
test('post-deployment verifier detects header, authentication, helper and draft regressions', async () => {
  for (const broken of ['csp', 'auth', 'utility', 'draft']) {
    const { fetchImpl } = transport({ broken });
    const result = await verifyDeployment('https://portfolio.example.invalid', { fetchImpl });
    assert.equal(result.pass, false); assert.ok(!JSON.stringify(result).includes('test-only-marker'));
  }
});
test('post-deployment verifier detects acceptance of a historical token without reading admin data', async () => {
  const { fetchImpl } = transport({ historicalAccepted: true });
  const result = await verifyDeployment('https://portfolio.example.invalid', { fetchImpl, historicalToken: 'test-only-token' });
  assert.equal(result.pass, false);
  assert.equal(result.checks.find(check => check.name === 'Historical signing default is rejected').pass, false);
});
test('post-deployment verifier rejects insecure or ambiguous origins before network access', async () => {
  for (const origin of ['http://portfolio.example.invalid', 'https://portfolio.example.invalid/path', 'https://portfolio.example.invalid/', 'https://user:pass@portfolio.example.invalid']) await assert.rejects(verifyDeployment(origin, { fetchImpl: () => assert.fail('No request expected') }));
});
