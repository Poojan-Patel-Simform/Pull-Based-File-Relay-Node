import type { Request, Response } from 'express';
import { AppError } from '../../../core/errors.js';
import { parse } from '../../../core/validate.js';
import { createRoomSchema, joinRoomSchema, roomIdParamSchema } from '../schemas/rooms.schemas.js';
import {
  createRoom,
  getRoom,
  joinRoom,
  leaveRoom,
  listRooms,
  regenerateInvite,
} from '../services/rooms.service.js';

/** `requireAuth` runs before every handler here. */
function userId(req: Request): string {
  if (!req.auth) throw AppError.unauthorized();
  return req.auth.user.id;
}

function roomId(req: Request): string {
  return parse(roomIdParamSchema, req.params).id;
}

export async function create(req: Request, res: Response): Promise<void> {
  const { room, invite } = await createRoom(userId(req), parse(createRoomSchema, req.body));
  res.status(201).json({ room, invite });
}

export async function list(req: Request, res: Response): Promise<void> {
  res.json({ rooms: await listRooms(userId(req)) });
}

export async function get(req: Request, res: Response): Promise<void> {
  res.json({ room: await getRoom(userId(req), roomId(req)) });
}

export async function join(req: Request, res: Response): Promise<void> {
  const { token } = parse(joinRoomSchema, req.body);
  res.json({ room: await joinRoom(userId(req), token) });
}

export async function reinvite(req: Request, res: Response): Promise<void> {
  res.status(201).json({ invite: await regenerateInvite(userId(req), roomId(req)) });
}

export async function leave(req: Request, res: Response): Promise<void> {
  await leaveRoom(userId(req), roomId(req));
  res.status(204).end();
}
