import { loadEnv } from 'vite';
import { ConfigurationError, validateServerEnvironment } from '../api/admin/_serverConfig.mjs';

try {
  const production = process.argv.includes('--production') || process.env.NODE_ENV === 'production';
  let environment = process.env;
  if (production) {
    if (process.env.NODE_ENV !== 'production') throw new ConfigurationError('INVALID_ENVIRONMENT', 'Production checks require NODE_ENV=production in the process environment. Local .env files are not loaded.');
  } else {
    const local = loadEnv('development', process.cwd(), '');
    environment = { ...local, ...process.env };
    if (environment.NODE_ENV !== 'development') throw new ConfigurationError('INVALID_ENVIRONMENT', 'Local checks require NODE_ENV=development.');
  }
  const { client } = validateServerEnvironment(environment);
  await client.close(); // Validation only: never connect, read, create, or write a database.
  process.stdout.write(`${production ? 'Production' : 'Development'} server configuration is valid. No database connection was opened.\n`);
} catch (error) {
  process.stderr.write(error instanceof ConfigurationError ? `[${error.code}] ${error.message}\n` : 'Server configuration validation failed.\n');
  process.exitCode = 1;
}
