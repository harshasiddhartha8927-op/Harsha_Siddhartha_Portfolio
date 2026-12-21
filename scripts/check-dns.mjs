import dns from 'node:dns';
import { loadEnv } from 'vite';
import { ConfigurationError, readMongoConfig, createValidatedMongoClient, configureDevelopmentDns } from '../api/admin/_serverConfig.mjs';

try {
  if (process.env.NODE_ENV === 'production') throw new ConfigurationError('DEVELOPMENT_ONLY', 'This diagnostic is Development only. Production DNS is left unchanged.');
  const environment = { ...loadEnv('development', process.cwd(), ''), ...process.env };
  const config = readMongoConfig(environment);
  if (config.environment !== 'development') throw new ConfigurationError('DEVELOPMENT_ONLY', 'This diagnostic requires Development settings.');
  const client = createValidatedMongoClient(config);
  const hostname = client.options.srvHost;
  await client.close();
  if (!hostname) throw new ConfigurationError('SRV_REQUIRED', 'This diagnostic requires a mongodb+srv URI.');
  console.log(`Node DNS before initialization: ${dns.getServers().join(', ')}`);
  configureDevelopmentDns(config);
  console.log(`Node DNS after initialization: ${dns.getServers().join(', ')}`);
  const records = await dns.promises.resolveSrv(`_mongodb._tcp.${hostname}`);
  const txt = await dns.promises.resolveTxt(hostname);
  console.log(`PASS: native Node SRV discovery found ${records.length} Atlas nodes; TXT lookup returned ${txt.length} record(s). No database connection was opened.`);
} catch (error) {
  const safeCode = typeof error?.code === 'string' && /^[A-Z0-9_]+$/.test(error.code) ? error.code : 'DNS_CHECK_FAILED';
  console.error(error instanceof ConfigurationError ? `[${error.code}] ${error.message}` : `[${safeCode}] DNS lookup failed. Check DNS server/network access. No fallback or URI changes were made.`);
  process.exitCode = 1;
}
