import { BSON, MongoServerError } from 'mongodb';
import type { MongoClient } from 'mongodb';
import type { Collection } from 'mongodb';
import type { PortfolioData, PortfolioMutation, PortfolioSnapshot } from '../../src/types/portfolio.js';
import { emptyPortfolio, normalizePortfolio, publicPortfolio } from '../../src/data/portfolioData.js';
import { applyMutation, PortfolioError } from './_portfolioMutations.js';
import { readMongoConfig, createValidatedMongoClient, configureDevelopmentDns, assertStoredEnvironment, assertApplicationRoles, ConfigurationError } from './_serverConfig.mjs';

// Reuse the existing collection and document identity in the configured database.
export const PORTFOLIO_COLLECTION = 'portfolio';
export const PORTFOLIO_DOCUMENT_ID = 'harsha_portfolio_data';
interface PortfolioDocument {
  _id: string;
  data: PortfolioData;
  revision?: number;
  updatedAt?: Date | string;
  environment?: 'development' | 'production';
}
let mongoClientPromise: Promise<MongoClient> | null = null;
let configuredClient: MongoClient | null = null;

// Used by command-line verification and graceful shutdown, not per request.
export async function closePortfolioConnection() {
  const client = configuredClient;
  mongoClientPromise = null;
  configuredClient = null;
  await client?.close();
}

export function validateStorageConfiguration() {
  const config = readMongoConfig();
  if (!configuredClient) {
    const client = createValidatedMongoClient(config);
    configureDevelopmentDns(config);
    configuredClient = client;
  }
  return config;
}

// Validate on serverless cold start without opening a database connection.
// Keep failures available for a safe JSON 503 response instead of module crashes.
let startupError: unknown;
try { validateStorageConfiguration(); } catch (error) { startupError = error; }

export async function getSecurityDatabase() {
  if (startupError) throw startupError;
  const config = validateStorageConfiguration();
  if (!mongoClientPromise) {
    const client = configuredClient!;
    mongoClientPromise = client.connect().then(async connected => {
      if (config.environment === 'production') {
        const status = await connected.db(config.database).command({ connectionStatus: 1, showPrivileges: false });
        assertApplicationRoles(status, config.database);
      }
      return connected;
    }).catch(async (error) => {
      mongoClientPromise = null;
      configuredClient = null;
      await client.close().catch(() => {});
      if (error instanceof ConfigurationError) throw error;
      throw new PortfolioError(503, 'DATABASE_UNAVAILABLE', 'MongoDB is unavailable. No changes were saved. Try again.');
    });
  }
  const client = await mongoClientPromise;
  return client.db(config.database);
}

async function getCollection(): Promise<Collection<PortfolioDocument>> {
  return (await getSecurityDatabase()).collection<PortfolioDocument>(PORTFOLIO_COLLECTION);
}

function updatedTime(doc: PortfolioDocument | null): string | null {
  if (!doc?.updatedAt) return null;
  const date = new Date(doc.updatedAt);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
function etag(doc: PortfolioDocument | null, onlyPublic: boolean) {
  return `"portfolio-${onlyPublic ? 'public' : 'admin'}-${doc?.revision ?? 0}-${updatedTime(doc) ?? 'empty'}"`;
}
function snapshot(doc: PortfolioDocument | null, onlyPublic: boolean): PortfolioSnapshot {
  const data = normalizePortfolio(doc?.data);
  return { data: onlyPublic ? publicPortfolio(data) : data, revision: doc?.revision ?? 0, updatedAt: updatedTime(doc) };
}

export async function readPortfolio(onlyPublic = false, ifNoneMatch?: string) {
  try {
    const collection = await getCollection();
    if (ifNoneMatch) {
      const metadata = await collection.findOne({ _id: PORTFOLIO_DOCUMENT_ID }, { projection: { revision: 1, updatedAt: 1, environment: 1 } });
      assertStoredEnvironment(metadata, readMongoConfig().environment);
      if (etag(metadata, onlyPublic) === ifNoneMatch) return { notModified: true as const, etag: ifNoneMatch };
    }
    const doc = await collection.findOne({ _id: PORTFOLIO_DOCUMENT_ID });
    assertStoredEnvironment(doc, readMongoConfig().environment);
    return { notModified: false as const, etag: etag(doc, onlyPublic), ...snapshot(doc, onlyPublic) };
  } catch (error) {
    if (error instanceof PortfolioError || error instanceof ConfigurationError) throw error;
    throw new PortfolioError(503, 'DATABASE_UNAVAILABLE', 'MongoDB is unavailable. Try again.');
  }
}

export async function getPortfolioData(): Promise<PortfolioData> {
  const result = await readPortfolio();
  return result.notModified ? emptyPortfolio() : result.data;
}

export async function updatePortfolioData(mutation: PortfolioMutation): Promise<PortfolioSnapshot> {
  try {
    const collection = await getCollection();
    for (let attempt = 0; attempt < 5; attempt++) {
      const current = await collection.findOne({ _id: PORTFOLIO_DOCUMENT_ID });
      const environment = readMongoConfig().environment as 'development' | 'production';
      assertStoredEnvironment(current, environment);
      const next = applyMutation(normalizePortfolio(current?.data), mutation);
      if (BSON.calculateObjectSize({ data: next }) > 15 * 1024 * 1024) {
        throw new PortfolioError(413, 'DATA_TOO_LARGE', 'Portfolio data is too large. Store large media externally and save its URL.');
      }
      const updatedAt = new Date();
      if (!current) {
        const doc: PortfolioDocument = { _id: PORTFOLIO_DOCUMENT_ID, data: next, revision: 1, updatedAt, environment };
        try { await collection.insertOne(doc, { writeConcern: { w: 'majority' } }); return snapshot(doc, false); }
        catch (error) { if (error instanceof MongoServerError && error.code === 11000) continue; throw error; }
      }
      // Compare-and-swap prevents concurrent editors from overwriting one another.
      // Only the requested section changes; unknown/legacy sections are retained.
      const revision = current.revision === undefined ? { $exists: false } : current.revision;
      const saved = await collection.findOneAndUpdate(
        { _id: PORTFOLIO_DOCUMENT_ID, revision },
        { $set: { [`data.${mutation.section}`]: next[mutation.section], updatedAt, environment }, $inc: { revision: 1 } },
        { returnDocument: 'after', includeResultMetadata: false, writeConcern: { w: 'majority' } },
      );
      if (saved) return snapshot(saved, false);
    }
    throw new PortfolioError(409, 'WRITE_CONFLICT', 'Another update is in progress. Refresh and try again.');
  } catch (error) {
    if (error instanceof PortfolioError || error instanceof ConfigurationError) throw error;
    // Never return success for a temporary JSON-file write or leak driver details.
    throw new PortfolioError(503, 'DATABASE_WRITE_FAILED', 'MongoDB could not confirm the save. Refresh before retrying.');
  }
}
