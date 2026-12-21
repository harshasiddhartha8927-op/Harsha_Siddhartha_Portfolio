import type { MongoClient } from 'mongodb';

export type ServerEnvironment = 'development' | 'production';
export interface MongoConfig {
  environment: ServerEnvironment;
  uri: string;
  database: string;
  allowedHosts: string[];
  developmentDnsServers: string[];
}
export class ConfigurationError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string);
}
export const DEVELOPMENT_TARGET: Readonly<{ database: string; host: string }>;
export const RATE_LIMIT_COLLECTION: string;
export function readMongoConfig(env?: NodeJS.ProcessEnv): MongoConfig;
export function readDevelopmentDnsServers(env?: NodeJS.ProcessEnv): string[];
export function configureDevelopmentDns(config: MongoConfig, resolver?: Pick<typeof import('node:dns'), 'getServers' | 'setServers'>): boolean;
export function createValidatedMongoClient(config: MongoConfig): MongoClient;
export function assertStoredEnvironment(document: { environment?: string } | null, environment: ServerEnvironment): void;
export function assertApplicationRoles(status: unknown, database: string): void;
export function readAuthConfig(env?: NodeJS.ProcessEnv): { username: string; passwordHash: string; sessionSecret: string };
export function readAppOrigin(env?: NodeJS.ProcessEnv): string;
export function readEmailConfig(env?: NodeJS.ProcessEnv): { apiKey: string; from: string };
export function validateServerEnvironment(env?: NodeJS.ProcessEnv): { config: MongoConfig; client: MongoClient };
