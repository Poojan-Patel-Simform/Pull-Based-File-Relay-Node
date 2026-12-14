import { createHash, randomBytes } from 'node:crypto';
import { AppError } from '../../../core/errors.js';
import { prisma } from '../../../core/db.js';
import { Prisma } from '../../../generated/prisma/client.js';
import { LOGIN_COOKIE, LOGIN_EXTEND_AFTER_MS, LOGIN_TTL_MS } from '../auth.config.js';
import type { LoginInput, RegisterInput } from '../schemas/auth.schemas.js';
import { readCookie } from '../utils/cookies.js';
import { burnPasswordCheck, hashPassword, verifyPassword } from '../utils/password.js';

export interface PublicUser {
  id: string;
  email: string;
  displayName: string;
}

export interface AuthContext {
  user: PublicUser;
  loginId: string;
  /** Present when the Login's expiry was just pushed forward and the cookie should be refreshed. */
  extendedTo?: Date;
  token: string;
}

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function toPublicUser(u: { id: string; email: string; displayName: string }): PublicUser {
  return { id: u.id, email: u.email, displayName: u.displayName };
}

export async function registerUser(input: RegisterInput): Promise<PublicUser> {
  const passwordHash = await hashPassword(input.password);
  try {
    const user = await prisma.user.create({
      data: { email: input.email, passwordHash, displayName: input.displayName },
    });
    return toPublicUser(user);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw AppError.conflict('Email is already registered', 'EMAIL_TAKEN');
    }
    throw err;
  }
}

/** Checks credentials; the same error is thrown for an unknown email and a wrong password. */
export async function verifyCredentials(input: LoginInput): Promise<PublicUser> {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  if (!user) {
    await burnPasswordCheck(input.password);
  } else if (await verifyPassword(user.passwordHash, input.password)) {
    return toPublicUser(user);
  }
  throw AppError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
}

/** Starts a Login for `userId`; returns the secret token (shown once) and its expiry. */
export async function createLogin(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + LOGIN_TTL_MS);
  await prisma.login.create({ data: { tokenHash: hashToken(token), userId, expiresAt } });
  return { token, expiresAt };
}

/**
 * Resolves a raw `Cookie` header to the authenticated User, or null.
 * Transport-agnostic: used by the HTTP middleware and the Socket.IO handshake.
 */
export async function authenticate(cookieHeader: string | undefined): Promise<AuthContext | null> {
  const token = readCookie(cookieHeader, LOGIN_COOKIE);
  if (!token || !TOKEN_PATTERN.test(token)) return null;

  const login = await prisma.login.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  const now = Date.now();
  if (!login || login.expiresAt.getTime() <= now) return null;

  const ctx: AuthContext = { user: toPublicUser(login.user), loginId: login.id, token };
  if (now - login.lastUsedAt.getTime() >= LOGIN_EXTEND_AFTER_MS) {
    const extendedTo = new Date(now + LOGIN_TTL_MS);
    await prisma.login.update({
      where: { id: login.id },
      data: { lastUsedAt: new Date(now), expiresAt: extendedTo },
    });
    ctx.extendedTo = extendedTo;
  }
  return ctx;
}

/** Ends the Login for this cookie header, if any, and returns its id. Idempotent. */
export async function endLogin(cookieHeader: string | undefined): Promise<string | null> {
  const token = readCookie(cookieHeader, LOGIN_COOKIE);
  if (!token || !TOKEN_PATTERN.test(token)) return null;
  const tokenHash = hashToken(token);
  const login = await prisma.login.findUnique({ where: { tokenHash }, select: { id: true } });
  await prisma.login.deleteMany({ where: { tokenHash } });
  return login?.id ?? null;
}

/** Deletes expired Logins and returns their ids. */
export async function purgeExpiredLogins(): Promise<string[]> {
  const expired = await prisma.login.findMany({
    where: { expiresAt: { lte: new Date() } },
    select: { id: true },
  });
  const ids = expired.map((l) => l.id);
  if (ids.length > 0) await prisma.login.deleteMany({ where: { id: { in: ids } } });
  return ids;
}
