import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

function buildPoolConfig(): PoolConfig {
  const connectionString = process.env['DATABASE_URL'] || process.env['POSTGRES_URL'];
  const isVercel = Boolean(process.env['VERCEL']);
  const explicitSsl = process.env['SQL_SSL'];

  if (connectionString) {
    const disableSsl =
      explicitSsl === 'false' ||
      connectionString.includes('sslmode=disable') ||
      connectionString.includes('localhost') ||
      connectionString.includes('127.0.0.1');
    return {
      connectionString,
      max: isVercel ? 3 : 10,
      idleTimeoutMillis: isVercel ? 10000 : 30000,
      connectionTimeoutMillis: 15000,
      ssl: disableSsl ? false : { rejectUnauthorized: false },
    };
  }

  const sqlPort = Number(process.env['SQL_PORT'] ?? 5432);
  const useSsl = explicitSsl === 'true';

  return {
    host: process.env['SQL_HOST'],
    port: Number.isFinite(sqlPort) ? sqlPort : 5432,
    user: process.env['SQL_USER'],
    password: process.env['SQL_PASSWORD'],
    database: process.env['SQL_DB_NAME'],
    max: isVercel ? 3 : 10,
    idleTimeoutMillis: isVercel ? 10000 : 30000,
    connectionTimeoutMillis: 15000,
    ssl: useSsl ? { rejectUnauthorized: false } : false,
  };
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool(buildPoolConfig());

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

export const pool = createPool();
export const db = drizzle(pool, { schema });
