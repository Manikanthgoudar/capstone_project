import { Request, Response, NextFunction } from 'express';

export class ApiError extends Error {
  status: number;
  details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function errorHandler(err: Error, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ApiError) {
    res.status(err.status).json({
      error: err.message,
      details: err.details,
    });
    return;
  }

  // Prisma known errors
  const anyErr = err as { code?: string; meta?: { target?: unknown } };
  if (anyErr.code === 'P2002') {
    res.status(409).json({ error: 'A record with these unique values already exists.' });
    return;
  }
  if (anyErr.code === 'P2025') {
    res.status(404).json({ error: 'Record not found.' });
    return;
  }

  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
}
