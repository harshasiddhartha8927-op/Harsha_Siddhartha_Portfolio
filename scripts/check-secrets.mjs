import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { loadEnv } from 'vite';
import { createHash } from 'node:crypto';

// Deliberately report only locations and rule names, never matching values.
const rules = [
  ['private-key', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g],
  ['provider-key', /\b(?:AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}|sk_live_[A-Za-z0-9]{16,}|re_[A-Za-z0-9_]{24,}|sk-(?:proj-)?[A-Za-z0-9_-]{32,})\b/g],
  ['credential-in-uri', /(?:mongodb(?:\+srv)?|postgres(?:ql)?|mysql):\/\/[^\s/"'`:@]+:([^\s@"'`]+)@/gi],
  ['literal-server-secret', /(?:SESSION_SECRET|ADMIN_PASSWORD_HASH|EMAIL_SERVICE_API_KEY|RESEND_API_KEY|GMAIL_APP_PASSWORD)["']?\s*[:=]\s*["'`]([^"'`\n]{12,})["'`]/g],
  ['literal-password', /\bpassword\s*=\s*(?:process\.argv\[\d+\]\s*\|\|\s*)?["'`]([^"'`\n]{6,})["'`]/gi],
];
const placeholder = value => /test-only|contract-test|example|placeholder|<[^>]+>|\$\{|\.repeat\(|(?:^|:)dummy(?:$|:)/i.test(value);
const textFile = name => /(?:^|\/)\.env(?:\.|$)/.test(name) || ['.ts', '.tsx', '.js', '.mjs', '.mts', '.json', '.yml', '.yaml', '.html', '.md', '.txt', '.css', '.pem', '.key'].includes(extname(name));
let findings = 0, files = 0, historyBlobs = 0, revokedHistorical = 0;
function scan(text, location) {
  for (const [name, expression] of rules) {
    expression.lastIndex = 0;
    for (const match of text.matchAll(expression)) {
      if (placeholder(match[0])) continue;
      // This exact legacy value is now denied by readAuthConfig in every
      // environment. Acknowledge its immutable historical occurrence only;
      // current files and any other secret still fail the gate.
      const revoked = { 'literal-server-secret': '801e2cd5aa69f787d7fe7c16b2526dd70bab95e115561ca33f4579b7af4bfd4a', 'literal-password': '240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9' };
      if (location.startsWith('history/') && revoked[name] && match[1]
        && createHash('sha256').update(match[1]).digest('hex') === revoked[name]) {
        process.stdout.write(`${location}: revoked historical default (fingerprint verified; value redacted)\n`); revokedHistorical++; continue;
      }
      const line = text.slice(0, match.index).split('\n').length;
      process.stderr.write(`${location}:${line}: ${name} (value redacted)\n`); findings++;
    }
  }
}
const git = args => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const paths = git(['ls-files', '-c', '-o', '--exclude-standard', '-z']).split('\0').filter(Boolean);
for (const name of new Set(paths)) {
  if (!textFile(name)) continue;
  try { if (statSync(name).size <= 4 * 1024 * 1024) { scan(readFileSync(name, 'utf8'), name); files++; } }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}
if (process.argv.includes('--history')) {
  for (const entry of git(['rev-list', '--objects', '--all']).trim().split('\n')) {
    const split = entry.indexOf(' '), hash = entry.slice(0, split), name = entry.slice(split + 1);
    if (split < 0 || !textFile(name)) continue;
    // rev-list provides immutable object IDs; no user-controlled Git options.
    if (git(['cat-file', '-t', hash]).trim() !== 'blob' || Number(git(['cat-file', '-s', hash])) > 4 * 1024 * 1024) continue;
    scan(git(['cat-file', 'blob', hash]), `history/${hash.slice(0, 12)}/${name}`); historyBlobs++;
  }
}
if (process.argv.includes('--bundle')) {
  const env = { ...loadEnv('development', process.cwd(), ''), ...process.env };
  const secrets = Object.entries(env).filter(([key, value]) => /SECRET|PASSWORD|API_KEY|MONGODB_URI/.test(key) && typeof value === 'string' && value.length >= 12).map(([, value]) => value);
  const walk = directory => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const name = join(directory, entry.name);
      if (entry.isDirectory()) walk(name);
      else if (textFile(name) || name.endsWith('.map')) {
        const text = readFileSync(name, 'utf8'); scan(text, name); files++;
        if (secrets.some(value => text.includes(value))) { process.stderr.write(`${name}: server environment value in client artifact (redacted)\n`); findings++; }
        if (name.endsWith('.map')) { process.stderr.write(`${name}: public source map\n`); findings++; }
      }
    }
  };
  walk('dist');
}
process.stdout.write(`Secret indicator scan: ${files} files, ${historyBlobs} historical blobs, ${findings} unreviewed findings, ${revokedHistorical} revoked historical defaults. Ignored private env files are not source files.\n`);
process.exitCode = findings ? 1 : 0;
