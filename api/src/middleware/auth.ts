import type { Request, Response, NextFunction } from 'express';

export function authMiddleware(req: Request, res: Response, next: NextFunction): void {
  const apiKey = process.env.API_KEY;
  
  // No key configured = dev mode, skip auth
  if (!apiKey) {
    next();
    return;
  }
  
  // Check Authorization header or x-api-key header
  const authHeader = req.headers.authorization;
  const xApiKey = req.headers['x-api-key'] as string | undefined;
  
  const providedKey = authHeader?.startsWith('Bearer ') 
    ? authHeader.slice(7) 
    : xApiKey;
  
  if (providedKey === apiKey) {
    next();
    return;
  }
  
  res.status(401).json({ error: 'Unauthorized: invalid or missing API key' });
}
