import { ConfigurationError, RATE_LIMIT_COLLECTION, validateServerEnvironment, readEmailConfig, assertStoredEnvironment, assertApplicationRoles } from '../../api/admin/_serverConfig.mjs';

const fail = (code, message) => { throw new ConfigurationError(code, message); };

// Configuration-only. Never loads local env files or contacts MongoDB/Resend.
export function validateReleaseConfiguration(env = process.env, nodeVersion = process.versions.node) {
  if (Number(nodeVersion.split('.')[0]) !== 24) fail('NODE_24_REQUIRED', 'Release checks require Node.js 24.');
  if (env.NODE_ENV !== 'production' || env.PORTFOLIO_ENV !== 'production') fail('PRODUCTION_REQUIRED', 'Release checks require NODE_ENV=production and PORTFOLIO_ENV=production.');
  const privateNames = /(?:SECRET|PASSWORD|MONGODB|RESEND|GMAIL|SERVICE_API_KEY|ADMIN_USERNAME)/i;
  if (Object.keys(env).some(key => /^(VITE_|NEXT_PUBLIC_)/.test(key) && privateNames.test(key) && env[key])) fail('PUBLIC_SECRET_FORBIDDEN', 'Remove server-only configuration from browser-exposed environment variable names.');
  const result = validateServerEnvironment(env);
  try { readEmailConfig(env); }
  catch (error) { void result.client.close(); throw error; }
  return result;
}

// Read-only remote checks. This deliberately cannot create users, collections,
// indexes or data. Provisioning requires the owner's separate approval.
export async function inspectProductionStorage(database, config) {
  const status = await database.command({ connectionStatus: 1, showPrivileges: false });
  assertApplicationRoles(status, config.database);
  const document = await database.collection('portfolio').findOne({ _id: 'harsha_portfolio_data' }, { projection: { _id: 0, environment: 1, 'data.contact.email': 1 } });
  assertStoredEnvironment(document, config.environment);
  if (!document) fail('PRODUCTION_CONTENT_MISSING', 'The intended portfolio document is absent. Review and approve content migration before publication.');
  if (typeof document.data?.contact?.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(document.data.contact.email) || document.data.contact.email.length > 254) fail('CONTACT_RECIPIENT_MISSING', 'Configure the intended contact recipient through an approved data change before publication.');
  const indexes = await database.collection(RATE_LIMIT_COLLECTION).listIndexes().toArray();
  if (!indexes.some(index => index.key?.expiresAt === 1 && Object.keys(index.key).length === 1 && index.expireAfterSeconds === 0)) fail('RATE_INDEX_MISSING', 'Provision the shared rate-limit collection and expiresAt TTL index through an approved change.');
  return { applicationRole: 'database-scoped readWrite', contentPresent: true, recipientPresent: true, sharedRateLimitIndex: true, writesPerformed: false };
}
