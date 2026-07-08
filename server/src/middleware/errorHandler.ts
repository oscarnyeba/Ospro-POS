import type { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { AppError } from '../lib/errors.js';

const DB_CONNECTION_CODES = new Set(['P1000', 'P1001', 'P1017']);

function isDbConnectionError(err: unknown): boolean {
  if (err instanceof Prisma.PrismaClientInitializationError) return true;
  if (
    err instanceof Prisma.PrismaClientKnownRequestError &&
    DB_CONNECTION_CODES.has(err.code)
  ) {
    return true;
  }
  return false;
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ error: err.message, code: err.code });
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      error: 'Validation failed',
      details: err.flatten().fieldErrors,
    });
  }

  if (isDbConnectionError(err)) {
    console.error('[database]', err);
    return res.status(503).json({
      error:
        'Database connection failed. Ensure PostgreSQL is running and DATABASE_URL in server/.env is correct.',
      code: 'DB_CONNECTION_FAILED',
    });
  }

  console.error(err);
  return res.status(500).json({ error: 'Internal server error' });
}
