import { MongoClient } from 'mongodb';
import dns from 'node:dns';
import { isIP } from 'node:net';
import { createHash } from 'node:crypto';

export class ConfigurationError extends Error {
  constructor(code, message) { super(message); this.name = 'ConfigurationError'; this.code = code; this.status = 503; }
}
const fail = (code, message) => { throw new ConfigurationError(code, message); };
const value = (env, name) => typeof env[name] === 'string' ? env[name].trim() : '';
// Non-secret target confirmed by the user. Never store a URI or password here.
export const DEVELOPMENT_TARGET = Object.freeze({ database: 'portfolio_db', host: 'cluster011.qw22e2u.mongodb.net' });
export const RATE_LIMIT_COLLECTION = '_security_rate_limits';
const developmentHost = host => host === DEVELOPMENT_TARGET.host || host.endsWith(`.${DEVELOPMENT_TARGET.host.split('.').slice(1).join('.')}`);

export function readDevelopmentDnsServers(env = process.env) {
  // Production always uses the hosting platform's DNS, even if this local-only
  // variable is accidentally copied into hosting settings.
  if (value(env, 'NODE_ENV') !== 'development' || value(env, 'PORTFOLIO_ENV') !== 'development') return [];
  const configured = value(env, 'DEV_DNS_SERVERS');
  if (!configured) return [];
  const servers = configured.split(',').map(server => server.trim());
  if (servers.some(server => !isIP(server))) fail('INVALID_DEVELOPMENT_DNS', 'DEV_DNS_SERVERS must be a comma-separated list of DNS server IP addresses.');
  return [...new Set(servers)];
}

// Call during server initialization, before any MongoDB SRV/TXT queries.
// Idempotence avoids resetting the resolver while later queries are in flight.
export function configureDevelopmentDns(config, resolver = dns) {
  if (config.environment !== 'development' || !config.developmentDnsServers?.length) return false;
  const servers = config.developmentDnsServers;
  if (servers.some(server => !isIP(server))) fail('INVALID_DEVELOPMENT_DNS', 'Development DNS configuration contains an invalid IP address.');
  const current = resolver.getServers();
  if (current.length === servers.length && current.every((server, index) => server === servers[index])) return false;
  try { resolver.setServers(servers); }
  catch { fail('DEVELOPMENT_DNS_FAILED', 'Could not configure Development DNS before database initialization.'); }
  return true;
}

// This module never reads .env files. Production consumes hosting variables only.
export function readMongoConfig(env = process.env) {
  const environment = value(env, 'NODE_ENV');
  if (!['development', 'production'].includes(environment)) fail('INVALID_ENVIRONMENT', 'NODE_ENV must be development or production.');
  if (value(env, 'PORTFOLIO_ENV') !== environment) fail('ENVIRONMENT_MISMATCH', 'PORTFOLIO_ENV must explicitly match NODE_ENV.');
  const uri = value(env, 'MONGODB_URI');
  if (!uri) fail('DATABASE_NOT_CONFIGURED', 'MONGODB_URI is required in the server environment.');
  if (!/^mongodb(?:\+srv)?:\/\//i.test(uri) || /<[^>]*>|%3c.*?%3e/i.test(uri)) fail('INVALID_MONGODB_URI', 'MONGODB_URI is invalid or still contains a placeholder.');
  const database = value(env, 'MONGODB_DATABASE');
  if (!/^[\w-]{1,63}$/.test(database) || ['admin', 'config', 'local'].includes(database.toLowerCase())) fail('INVALID_DATABASE', 'MONGODB_DATABASE must name the intended portfolio database explicitly.');
  if (environment === 'production' && database.toLowerCase() === 'test') fail('UNSAFE_DATABASE', 'The default test database is not allowed in production.');
  const allowedHosts = value(env, 'MONGODB_ALLOWED_HOSTS').toLowerCase().split(',').map(host => host.trim()).filter(Boolean);
  if (!allowedHosts.length || allowedHosts.some(host => /[*\s/@?]/.test(host))) fail('HOSTS_NOT_CONFIGURED', 'MONGODB_ALLOWED_HOSTS must list the intended cluster hostnames, without credentials or wildcards.');
  if (environment === 'development' && (database !== DEVELOPMENT_TARGET.database || allowedHosts.some(host => host !== DEVELOPMENT_TARGET.host))) fail('DEVELOPMENT_TARGET_MISMATCH', 'Development must use the confirmed Cluster011 host and portfolio_db database.');
  if (environment === 'production' && allowedHosts.some(developmentHost)) fail('DEVELOPMENT_CLUSTER_FORBIDDEN', 'Production must use a separate production cluster. The Development cluster is forbidden.');
  return { environment, uri, database, allowedHosts, developmentDnsServers: readDevelopmentDnsServers(env) };
}

// The native driver's parser validates the URI without opening a connection.
// The returned client is then reused by dbStore's single cached connect promise.
export function createValidatedMongoClient(config) {
  let client;
  try { client = new MongoClient(config.uri, { serverSelectionTimeoutMS: 5000, connectTimeoutMS: 10000 }); }
  catch { fail('INVALID_MONGODB_URI', 'MONGODB_URI could not be parsed. Check the server-side value.'); }
  const hosts = client.options.srvHost ? [client.options.srvHost.toLowerCase()]
    : client.options.hosts.map(host => host.host.toLowerCase());
  if (!hosts.length || hosts.some(host => !config.allowedHosts.includes(host))) fail('CLUSTER_MISMATCH', 'The MongoDB URI does not match the cluster hostnames allowed for this environment.');
  if (config.environment === 'production' && hosts.some(developmentHost)) fail('DEVELOPMENT_CLUSTER_FORBIDDEN', 'Production cannot connect to the Development cluster.');
  const databasePath = config.uri.split('?')[0].split('/').slice(3).join('/');
  if (databasePath && client.options.dbName !== config.database) fail('DATABASE_MISMATCH', 'The database in MONGODB_URI does not match MONGODB_DATABASE.');
  // The driver normalizes URI flags into Node TLS options. Check the effective
  // options as well as tlsInsecure; the original flag names may disappear.
  if (config.environment === 'production' && (!client.options.tls || client.options.tlsInsecure || client.options.rejectUnauthorized === false || client.options.checkServerIdentity)) fail('TLS_REQUIRED', 'Production MongoDB connections must use verified TLS.');
  if (config.environment === 'production' && (!client.options.credentials?.username || !client.options.credentials?.password)) fail('DATABASE_AUTH_REQUIRED', 'Production MongoDB requires a dedicated authenticated application user.');
  return client;
}

export function assertStoredEnvironment(document, environment) {
  if (document?.environment && document.environment !== environment) fail('STORED_ENVIRONMENT_MISMATCH', 'This portfolio document belongs to a different environment. No writes are allowed.');
}

export function assertApplicationRoles(status, database) {
  const roles = status?.authInfo?.authenticatedUserRoles;
  if (!Array.isArray(roles) || !roles.length || roles.some(role => role?.role !== 'readWrite' || role?.db !== database)) fail('DATABASE_ROLE_REVIEW_REQUIRED', 'Use only the readWrite role on the intended application database. Broad or custom roles require a separate privilege review.');
}

export function readAuthConfig(env = process.env) {
  const username = value(env, 'ADMIN_USERNAME');
  const passwordHash = value(env, 'ADMIN_PASSWORD_HASH').replace(/\\\$/g, '$');
  const sessionSecret = value(env, 'SESSION_SECRET');
  // Fingerprint of the exposed historical default. Never accept it again,
  // even if copied into a fresh hosting environment.
  if (createHash('sha256').update(sessionSecret).digest('hex') === '801e2cd5aa69f787d7fe7c16b2526dd70bab95e115561ca33f4579b7af4bfd4a') fail('AUTH_SECRET_REVOKED', 'This session secret was exposed in repository history. Replace it with a new private random value and restart the server.');
  const cost = Number(passwordHash.slice(4, 6));
  if (!username || username.length > 128 || !/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(passwordHash) || cost < 10 || cost > 14 || sessionSecret.length < 32) {
    fail('AUTH_NOT_CONFIGURED', 'Configure ADMIN_USERNAME, a valid ADMIN_PASSWORD_HASH, and SESSION_SECRET of at least 32 characters on the server.');
  }
  return { username, passwordHash, sessionSecret };
}

export function readAppOrigin(env = process.env) {
  const configured = value(env, 'APP_ORIGIN');
  if (!configured && value(env, 'NODE_ENV') === 'development') return '';
  try {
    const url = new URL(configured);
    if (url.origin !== configured || url.username || url.password || (value(env, 'NODE_ENV') === 'production' ? url.protocol !== 'https:' : !['http:', 'https:'].includes(url.protocol))) throw new Error();
    return url.origin;
  } catch { fail('ORIGIN_NOT_CONFIGURED', 'APP_ORIGIN must be the exact site origin (HTTPS in Production), without a path or trailing slash.'); }
}

export function readEmailConfig(env = process.env) {
  const provider = value(env, 'EMAIL_PROVIDER') || 'resend';
  if (provider === 'gmail') {
    const user = value(env, 'GMAIL_USER').toLowerCase();
    const appPassword = value(env, 'GMAIL_APP_PASSWORD').replace(/\s/g, '');
    if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:gmail|googlemail)\.com$/.test(user) || user.length > 254 || !/^[a-zA-Z0-9]{16}$/.test(appPassword)) {
      fail('GMAIL_NOT_CONFIGURED', 'Configure GMAIL_USER and a Google App Password privately on the server.');
    }
    return { provider, user, appPassword, from: `Portfolio Contact Form <${user}>` };
  }
  if (provider !== 'resend') fail('INVALID_EMAIL_PROVIDER', 'EMAIL_PROVIDER must be resend or gmail.');
  const apiKey = value(env, 'EMAIL_SERVICE_API_KEY') || value(env, 'RESEND_API_KEY');
  const from = value(env, 'EMAIL_FROM') || (value(env, 'NODE_ENV') === 'development' ? 'Portfolio Contact Form <onboarding@resend.dev>' : '');
  if (!apiKey || !from) fail('EMAIL_NOT_CONFIGURED', 'Configure a server-side email service key and EMAIL_FROM for contact delivery.');
  const address = from.match(/^(?:[^<>\r\n]{1,80} <)?([^\s<>@]+@[^\s<>@]+\.[^\s<>@]+)>?$/)?.[1];
  if (!address || from.length > 320 || /[\r\n\u0000]/.test(from) || from.includes('<') !== from.endsWith('>')) fail('INVALID_EMAIL_SENDER', 'EMAIL_FROM must be a valid sender address with no line breaks.');
  if (value(env, 'NODE_ENV') === 'production' && address.toLowerCase().endsWith('@resend.dev')) fail('EMAIL_SENDER_REQUIRED', 'Production contact delivery requires a sender on your verified domain.');
  return { provider, apiKey, from };
}

export function validateServerEnvironment(env = process.env) {
  const config = readMongoConfig(env);
  const client = createValidatedMongoClient(config);
  readAuthConfig(env);
  readAppOrigin(env);
  return { config, client };
}
