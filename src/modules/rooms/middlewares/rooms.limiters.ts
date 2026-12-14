import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { AppError } from '../../../core/errors.js';
import { JOIN_RATE_MAX_PER_IP, JOIN_RATE_WINDOW_MS } from '../rooms.config.js';

const rateLimited: RequestHandler = (_req, _res, next) => {
  next(AppError.tooManyRequests('Too many attempts, try again later'));
};

/** Join attempts per client IP, so Invite tokens cannot be guessed. */
export const joinLimiter = rateLimit({
  windowMs: JOIN_RATE_WINDOW_MS,
  limit: JOIN_RATE_MAX_PER_IP,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: rateLimited,
});
