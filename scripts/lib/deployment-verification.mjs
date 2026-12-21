// Low-volume GET-only checks. Never returns response bodies, cookies or tokens.
export async function verifyDeployment(origin, { fetchImpl = fetch, historicalToken } = {}) {
  const parsed = new URL(origin);
  if (parsed.origin !== origin || parsed.protocol !== 'https:' || parsed.username || parsed.password) throw new Error('Use an exact HTTPS origin with no credentials, path or trailing slash.');
  const checks = [];
  const record = (name, pass) => checks.push({ name, pass: Boolean(pass) });
  async function get(path, headers = {}) {
    try {
      const response = await fetchImpl(origin + path, { method: 'GET', redirect: 'manual', headers, signal: AbortSignal.timeout(15000) });
      const text = await response.text();
      let body; try { body = JSON.parse(text); } catch {}
      return { status: response.status, headers: response.headers, body, text };
    } catch { record(`Network request: ${path}`, false); return null; }
  }
  const home = await get('/');
  record('Home serves successfully over verified HTTPS', home?.status === 200);
  const csp = home?.headers.get('content-security-policy') || '';
  record('CSP restricts scripts, objects and framing', /(?:^|;)\s*script-src 'self'\s*(?:;|$)/.test(csp) && csp.includes("object-src 'none'") && csp.includes("frame-ancestors 'none'"));
  for (const name of ['strict-transport-security', 'x-content-type-options', 'x-frame-options', 'referrer-policy', 'permissions-policy', 'cross-origin-opener-policy']) record(`Header: ${name}`, Boolean(home?.headers.get(name)));
  const page = await get('/admin/login');
  record('Admin login page has private/no-store caching', page?.status === 200 && /private.*no-store/.test(page.headers.get('cache-control') || ''));
  for (const path of ['/api/admin/data', '/api/admin/session']) {
    const response = await get(path);
    record(`Guest denied: ${path}`, path.endsWith('/session') ? response?.status === 200 && response.body?.authenticated === false : response?.status === 401 && !response.body?.data);
    record(`Private/no-store API: ${path}`, /private.*no-store/.test(response?.headers.get('cache-control') || ''));
    record(`No credentialed wildcard CORS: ${path}`, !(response?.headers.get('access-control-allow-origin') === '*' && response?.headers.get('access-control-allow-credentials') === 'true'));
  }
  for (const path of ['/api/admin/authHelper', '/api/admin/_authHelper']) record(`Utility not deployed: ${path}`, (await get(path))?.status === 404);
  const publicResponse = await get('/api/portfolio');
  const data = publicResponse?.body?.data;
  record('Public API serves confirmed data', publicResponse?.status === 200 && publicResponse.body?.success === true && data);
  record('Public projects/services are published', Array.isArray(data?.projects) && Array.isArray(data?.services) && [...data.projects, ...data.services].every(item => item.status === 'published'));
  if (historicalToken) {
    const response = await get('/api/admin/session', { Cookie: `admin_session=${historicalToken}` });
    record('Historical signing default is rejected', response?.status === 200 && response.body?.authenticated === false);
  }
  return { origin, pass: checks.every(check => check.pass), requestsAreReadOnly: true, checks };
}
