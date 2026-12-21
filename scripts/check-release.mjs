import { ConfigurationError } from '../api/admin/_serverConfig.mjs';
import { validateReleaseConfiguration } from './lib/production-readiness.mjs';

try {
  const { client } = validateReleaseConfiguration();
  await client.close();
  process.stdout.write('Release configuration validates: Node.js 24, exact HTTPS origin, separate authenticated MongoDB target, server-only auth and email settings. No database connection or provider request was made. Storage permissions, content, sender verification and backup status still require verification.\n');
} catch (error) {
  process.stderr.write(error instanceof ConfigurationError ? `[${error.code}] ${error.message}\n` : 'Release configuration validation failed; private values were not logged.\n');
  process.exitCode = 1;
}
