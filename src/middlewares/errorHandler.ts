import type { ErrorRequestHandler } from 'express';
import { isProduction } from '../config/env.js';
import { AppError } from '../core/errors.js';
import { logger } from '../core/logger.js';

interface HttpLikeError {
  status?: number;
  statusCode?: number;
  type?: string;
}

export const errorHandler: ErrorRequestHandler = (err: unknown, req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  let status = 500;
  let code = 'INTERNAL_ERROR';
  let message = 'Internal server error';
  let details: unknown;

  if (err instanceof AppError) {
    ({ statusCode: status, code, message, details } = err);
  } else if (err instanceof Error) {
    // Errors raised by Express/body-parser carry a 4xx status.
    const http = err as Error & HttpLikeError;
    const s = http.statusCode ?? http.status;
    if (s && s >= 400 && s < 500) {
      status = s;
      code = 'BAD_REQUEST';
      message = err.message;
    }
  }

  if (status >= 500) {
    logger.error({ err, reqId: req.id }, 'Unhandled error');
    if (isProduction) message = 'Internal server error';
  }

  res.status(status).json({
    error: { code, message, requestId: req.id, ...(details === undefined ? {} : { details }) },
  });
};
