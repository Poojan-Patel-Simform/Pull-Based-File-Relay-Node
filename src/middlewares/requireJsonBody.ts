import type { RequestHandler } from 'express';
import { AppError } from '../core/errors.js';

/**
 * Bodies must be JSON (a request without a body passes). Complements
 * `originCheck`: a cross-site HTML form cannot send `application/json`
 * without a CORS preflight, so this closes the simple-form CSRF vector.
 */
export const requireJsonBody: RequestHandler = (req, _res, next) => {
  if (req.is('json') === false) {
    next(AppError.unsupportedMediaType('Content-Type must be application/json'));
    return;
  }
  next();
};
