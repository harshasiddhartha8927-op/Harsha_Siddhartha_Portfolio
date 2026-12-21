import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { verifyDeployment } from './lib/deployment-verification.mjs';

try {
  const args = process.argv.slice(2);
  const origin = args.find(arg => !arg.startsWith('--')) || 'https://harsha-siddhartha-portfolio.vercel.app';
  let historicalToken;
  if (args.includes('--historical-default')) {
    const source = execFileSync('git', ['show', '719428b2eee4ff7aba1968f6e51ad6ee1881dbd8:api/admin/authHelper.ts'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const value = source.match(/DEFAULT_SESSION_SECRET\s*=\s*['"]([^'"]+)['"]/)?.[1];
    if (!value || createHash('sha256').update(value).digest('hex') !== '801e2cd5aa69f787d7fe7c16b2526dd70bab95e115561ca33f4579b7af4bfd4a') throw new Error();
    historicalToken = jwt.sign({ username: 'security-review-synthetic', role: 'admin' }, value, { algorithm: 'HS256', expiresIn: 60, issuer: 'portfolio-admin', audience: 'portfolio-admin' });
  }
  const result = await verifyDeployment(origin, { historicalToken });
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  process.exitCode = result.pass ? 0 : 1;
} catch {
  process.stderr.write('Deployment could not be verified. Use an exact HTTPS origin; historical-default checks also require the reviewed repository history. No private response bodies, tokens or credentials were logged.\n');
  process.exitCode = 1;
}
