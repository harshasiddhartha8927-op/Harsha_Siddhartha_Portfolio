import { ConfigurationError } from '../api/admin/_serverConfig.mjs';
import { validateReleaseConfiguration, inspectProductionStorage } from './lib/production-readiness.mjs';

let client;
try {
  const validated = validateReleaseConfiguration();
  client = validated.client;
  await client.connect();
  const checks = await inspectProductionStorage(client.db(validated.config.database), validated.config);
  process.stdout.write(JSON.stringify({ check: 'Production storage prerequisites', ...checks }) + '\n');
} catch (error) {
  process.stderr.write(error instanceof ConfigurationError ? `[${error.code}] ${error.message}\n` : 'Production storage could not be verified. Check connectivity, read permissions and collection/index provisioning. No changes were made; private driver details were not logged.\n');
  process.exitCode = 1;
} finally { await client?.close().catch(() => {}); }
