import { z } from 'zod';
import { ROOM_NAME_MAX } from '../rooms.config.js';

export const createRoomSchema = z.object({
  role: z.enum(['sender', 'receiver']),
  name: z.string().trim().min(1).max(ROOM_NAME_MAX).optional(),
});

/** Matches a 32-byte base64url token. */
export const joinRoomSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
});

export const roomIdParamSchema = z.object({ id: z.uuid() });

export type CreateRoomInput = z.infer<typeof createRoomSchema>;
