import bcrypt from 'bcryptjs';
import { createHash } from 'node:crypto';

async function readPassword() {
  if (process.argv.length > 2) throw new Error('Do not pass passwords as command-line arguments. Enter the password at the hidden prompt.');
  if (!process.stdin.isTTY) {
    let input = '';
    for await (const chunk of process.stdin) {
      input += chunk.toString('utf8');
      if (Buffer.byteLength(input) > 256) throw new Error('Password input is too long.');
    }
    return input.replace(/\r?\n$/, '');
  }
  process.stderr.write('New admin password (hidden): ');
  process.stdin.setEncoding('utf8');
  process.stdin.setRawMode(true);
  process.stdin.resume();
  return new Promise((resolve, reject) => {
    let input = '';
    const cleanup = () => {
      process.stdin.removeListener('data', onData);
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stderr.write('\n');
    };
    const onData = chunk => {
      for (const character of chunk) {
        if (character === '\u0003') { cleanup(); reject(new Error('Cancelled.')); return; }
        if (character === '\r' || character === '\n') { cleanup(); resolve(input); return; }
        if (character === '\u007f' || character === '\b') input = Array.from(input).slice(0, -1).join('');
        else if (character >= ' ' && input.length < 128) input += character;
      }
    };
    process.stdin.on('data', onData);
  });
}
try {
  const password = await readPassword();
  if (password.length < 12 || Buffer.byteLength(password) > 72) throw new Error('Use at least 12 characters and at most 72 UTF-8 bytes.');
  if (createHash('sha256').update(password).digest('hex') === '240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9') throw new Error('Choose a new private password.');
  const hash = await bcrypt.hash(password, 12);
  process.stdout.write(`ADMIN_PASSWORD_HASH=${hash}\n`);
} catch (error) {
  process.stderr.write(error.message + '\n');
  process.exitCode = 1;
}
