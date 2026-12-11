import type { RequestHandler } from 'express';
import { AppError } from '../../../core/errors.js';
import { authenticate } from '../services/auth.service.js';
import { setLoginCookie } from '../utils/cookies.js';

/** Rejects with 401 unless the request carries a valid Login; sets `req.auth` otherwise. */
export const requireAuth: RequestHandler = async (req, res, next) => {
  const ctx = await authenticate(req.headers.cookie);
  if (!ctx) {
    next(AppError.unauthorized());
    return;
  }
  if (ctx.extendedTo) setLoginCookie(res, ctx.token, ctx.extendedTo);
  req.auth = ctx;
  next();
};
