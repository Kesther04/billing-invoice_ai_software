// src/config/prisma.ts
// Centralized Prisma client instance for the app.
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/client';
import { env } from './env';
import { logger } from '../shared/utils/logger';

const connectionString = env.DATABASE_URL;

const pool = new Pool({ connectionString });
// The database closing an idle connection emits this; unhandled, it would
// crash the whole server.
pool.on('error', (err) => logger.warn({ err }, '[prisma] idle connection dropped'));
const adapter = new PrismaPg(pool);

const prisma = new PrismaClient({
    adapter,
    log: [
        { emit: "event", level: "error" },
        { emit: "event", level: "warn" },
    ],
});

prisma.$on('warn', (e) => logger.warn({ target: e.target }, `[prisma] ${e.message}`));
prisma.$on('error', (e) => logger.debug({ target: e.target }, `[prisma] ${e.message}`)); // callers report the error itself

export default prisma;