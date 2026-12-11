import type { Response } from 'express';
import { isProduction } from '../../../config/env.js';
import { LOGIN_COOKIE } from '../auth.config.js';

const cookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: 'lax',
  path: '/',
} as const;

/** Returns the value of cookie `name` from a raw `Cookie` header, if present. */
export function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return undefined;
}

export function setLoginCookie(res: Response, token: string, expiresAt: Date): void {
  res.cookie(LOGIN_COOKIE, token, { ...cookieOptions, expires: expiresAt });
}

export function clearLoginCookie(res: Response): void {
  res.clearCookie(LOGIN_COOKIE, cookieOptions);
}
