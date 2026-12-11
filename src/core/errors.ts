export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly code = 'INTERNAL_ERROR',
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }

  static badRequest(message: string, details?: unknown): AppError {
    return new AppError(400, message, 'BAD_REQUEST', details);
  }

  static unauthorized(message = 'Authentication required', code = 'UNAUTHORIZED'): AppError {
    return new AppError(401, message, code);
  }

  static forbidden(message = 'Forbidden'): AppError {
    return new AppError(403, message, 'FORBIDDEN');
  }

  static notFound(message = 'Resource not found'): AppError {
    return new AppError(404, message, 'NOT_FOUND');
  }

  static conflict(message: string, code = 'CONFLICT'): AppError {
    return new AppError(409, message, code);
  }

  static unsupportedMediaType(message: string): AppError {
    return new AppError(415, message, 'UNSUPPORTED_MEDIA_TYPE');
  }

  static tooManyRequests(message = 'Too many requests'): AppError {
    return new AppError(429, message, 'RATE_LIMITED');
  }
}
