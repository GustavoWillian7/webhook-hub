import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';

const ADMIN_API_KEY = process.env.ADMIN_API_KEY || '';

export function requireAdminKey(req: Request, res: Response, next: NextFunction): void {
  const provided = req.headers['x-admin-key'];

  if (typeof provided !== 'string' || !timingSafeCompare(provided, ADMIN_API_KEY)) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  next();
}

function timingSafeCompare(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
}
