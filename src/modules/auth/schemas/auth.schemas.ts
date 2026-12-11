import { z } from 'zod';
import { DISPLAY_NAME_MAX, EMAIL_MAX, PASSWORD_MAX, PASSWORD_MIN } from '../auth.config.js';

const email = z.string().trim().toLowerCase().max(EMAIL_MAX).pipe(z.email());

export const registerSchema = z.object({
  email,
  password: z.string().min(PASSWORD_MIN).max(PASSWORD_MAX),
  displayName: z.string().trim().min(1).max(DISPLAY_NAME_MAX),
});

export const loginSchema = z.object({
  email,
  // No length floor here: login must not reveal the password policy or reject old passwords.
  password: z.string().min(1).max(PASSWORD_MAX),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
