import type { RequestHandler } from 'express';
import { env } from '../config/env.js';
import { AppError } from '../core/errors.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * True if `origin` is one of the configured CORS origins ("*" allows any).
 * Shared by the HTTP guard below and the WebSocket upgrade handler (ADR 0006).
 */
export function isAllowedOrigin(origin: string): boolean {
  return env.CORS_ORIGINS.includes('*') || env.CORS_ORIGINS.includes(origin);
}

/**
 * CSRF defence for cookie auth: browsers always send `Origin` on cross-origin
 * unsafe requests, so a present-but-unlisted Origin is rejected. Requests with
 * no Origin (curl, server-to-server) carry no ambient browser cookies and pass.
 */
export const originCheck: RequestHandler = (req, _res, next) => {
  const origin = req.headers.origin;
  if (!SAFE_METHODS.has(req.method) && origin !== undefined && !isAllowedOrigin(origin)) {
    next(AppError.forbidden('Origin not allowed'));
    return;
  }
  next();
};
