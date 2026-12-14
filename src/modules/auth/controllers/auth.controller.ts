import type { Request, Response } from 'express';
import { parse } from '../../../core/validate.js';
import { disconnectLogin } from '../../../realtime/server.js';
import { loginSchema, registerSchema } from '../schemas/auth.schemas.js';
import {
  createLogin,
  endLogin,
  registerUser,
  verifyCredentials,
} from '../services/auth.service.js';
import { clearLoginCookie, setLoginCookie } from '../utils/cookies.js';

export async function register(req: Request, res: Response): Promise<void> {
  const user = await registerUser(parse(registerSchema, req.body));
  const login = await createLogin(user.id);
  setLoginCookie(res, login.token, login.expiresAt);
  res.status(201).json({ user });
}

export async function login(req: Request, res: Response): Promise<void> {
  const user = await verifyCredentials(parse(loginSchema, req.body));
  const created = await createLogin(user.id);
  setLoginCookie(res, created.token, created.expiresAt);
  res.json({ user });
}

export async function logout(req: Request, res: Response): Promise<void> {
  const loginId = await endLogin(req.headers.cookie);
  if (loginId) disconnectLogin(loginId);
  clearLoginCookie(res);
  res.status(204).end();
}

export function me(req: Request, res: Response): void {
  res.json({ user: req.auth?.user });
}
