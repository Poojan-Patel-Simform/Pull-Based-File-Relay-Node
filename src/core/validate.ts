import { z } from 'zod';
import { AppError } from './errors.js';

/** Parses `input` with `schema`, throwing a 400 AppError with field errors on failure. */
export function parse<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw AppError.badRequest('Invalid request', z.flattenError(result.error).fieldErrors);
  }
  return result.data;
}
