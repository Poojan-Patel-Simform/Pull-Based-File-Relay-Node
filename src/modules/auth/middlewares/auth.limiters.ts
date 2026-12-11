import type { RequestHandler } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { AppError } from '../../../core/errors.js';
import { RATE_MAX_FAILURES_PER_EMAIL, RATE_MAX_PER_IP, RATE_WINDOW_MS } from '../auth.config.js';

const rateLimited: RequestHandler = (_req, _res, next) => {
  next(AppError.tooManyRequests('Too many attempts, try again later'));
};

const common = {
  windowMs: RATE_WINDOW_MS,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: rateLimited,
} as const;

/** Every register/login request, per client IP. */
export const ipLimiter = rateLimit({ ...common, limit: RATE_MAX_PER_IP });

function submittedEmail(body: unknown): string | undefined {
  if (typeof body !== 'object' || body === null || !('email' in body)) return undefined;
  const { email } = body;
  return typeof email === 'string' ? email.trim().toLowerCase() : undefined;
}

/** Failed logins per submitted email. Throttles only; never locks the account. */
export const loginEmailLimiter = rateLimit({
  ...common,
  limit: RATE_MAX_FAILURES_PER_EMAIL,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => {
    const email = submittedEmail(req.body);
    return email === undefined ? ipKeyGenerator(req.ip ?? '') : `email:${email}`;
  },
});
