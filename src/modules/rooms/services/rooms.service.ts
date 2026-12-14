import { createHash, randomBytes } from 'node:crypto';
import { prisma } from '../../../core/db.js';
import { AppError } from '../../../core/errors.js';
import type { Prisma, SeatRole } from '../../../generated/prisma/client.js';
import {
  publishMemberJoined,
  publishMemberLeft,
  publishSeatTaken,
} from '../realtime/rooms.events.js';
import { INVITE_TTL_MS, MAX_ROOMS_PER_USER } from '../rooms.config.js';
import type { CreateRoomInput } from '../schemas/rooms.schemas.js';

const roomInclude = {
  seats: {
    orderBy: { number: 'asc' },
    include: { user: { select: { id: true, displayName: true } } },
  },
} satisfies Prisma.RoomInclude;

type RoomWithSeats = Prisma.RoomGetPayload<{ include: typeof roomInclude }>;

export interface RoomView {
  id: string;
  name: string | null;
  createdAt: Date;
  lastActivityAt: Date;
  /** The caller's own role in this Room. */
  yourRole: 'sender' | 'receiver';
  seats: {
    number: number;
    role: 'sender' | 'receiver';
    member: { id: string; displayName: string } | null;
  }[];
}

export interface IssuedInvite {
  token: string;
  expiresAt: Date;
}

const INVALID_INVITE = () => new AppError(400, 'Invalid or expired invite', 'INVALID_INVITE');

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function roleName(role: SeatRole): 'sender' | 'receiver' {
  return role === 'SENDER' ? 'sender' : 'receiver';
}

function toView(room: RoomWithSeats, userId: string): RoomView {
  const mine = room.seats.find((s) => s.userId === userId);
  if (!mine) throw AppError.notFound('Room not found');
  return {
    id: room.id,
    name: room.name,
    createdAt: room.createdAt,
    lastActivityAt: room.lastActivityAt,
    yourRole: roleName(mine.role),
    seats: room.seats.map((s) => ({
      number: s.number,
      role: roleName(s.role),
      member: s.user ? { id: s.user.id, displayName: s.user.displayName } : null,
    })),
  };
}

function newInvite(): IssuedInvite & { tokenHash: string } {
  const token = randomBytes(32).toString('base64url');
  return {
    token,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + INVITE_TTL_MS),
  };
}

async function assertUnderRoomLimit(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  const count = await tx.seat.count({ where: { userId } });
  if (count >= MAX_ROOMS_PER_USER) {
    throw AppError.conflict(
      `You can be in at most ${String(MAX_ROOMS_PER_USER)} rooms`,
      'ROOM_LIMIT_REACHED',
    );
  }
}

/** Loads a Room only if `userId` currently holds one of its Seats; otherwise 404. */
async function getMemberRoom(
  tx: Prisma.TransactionClient,
  roomId: string,
  userId: string,
): Promise<RoomWithSeats> {
  const room = await tx.room.findFirst({
    where: { id: roomId, seats: { some: { userId } } },
    include: roomInclude,
  });
  if (!room) throw AppError.notFound('Room not found');
  return room;
}

export async function createRoom(
  userId: string,
  input: CreateRoomInput,
): Promise<{ room: RoomView; invite: IssuedInvite }> {
  const invite = newInvite();
  const mine: SeatRole = input.role === 'sender' ? 'SENDER' : 'RECEIVER';
  const other: SeatRole = mine === 'SENDER' ? 'RECEIVER' : 'SENDER';

  const room = await prisma.$transaction(async (tx) => {
    await assertUnderRoomLimit(tx, userId);
    return tx.room.create({
      data: {
        name: input.name ?? null,
        seats: {
          create: [
            { number: 1, role: mine, userId, joinedAt: new Date() },
            { number: 2, role: other },
          ],
        },
        invite: { create: { tokenHash: invite.tokenHash, expiresAt: invite.expiresAt } },
      },
      include: roomInclude,
    });
  });

  await publishSeatTaken(userId, room.id);

  return {
    room: toView(room, userId),
    invite: { token: invite.token, expiresAt: invite.expiresAt },
  };
}

export async function listRooms(userId: string): Promise<RoomView[]> {
  const rooms = await prisma.room.findMany({
    where: { seats: { some: { userId } } },
    include: roomInclude,
    orderBy: { lastActivityAt: 'desc' },
  });
  return rooms.map((r) => toView(r, userId));
}

export async function getRoom(userId: string, roomId: string): Promise<RoomView> {
  return toView(await getMemberRoom(prisma, roomId, userId), userId);
}

export async function joinRoom(userId: string, token: string): Promise<RoomView> {
  const { view, seatNumber } = await prisma.$transaction(async (tx) => {
    const invite = await tx.invite.findUnique({ where: { tokenHash: hashToken(token) } });
    if (!invite || invite.expiresAt.getTime() <= Date.now()) throw INVALID_INVITE();

    const existing = await tx.seat.findFirst({ where: { roomId: invite.roomId, userId } });
    if (existing) throw AppError.conflict('You are already in this room', 'ALREADY_MEMBER');
    await assertUnderRoomLimit(tx, userId);

    const vacant = await tx.seat.findFirst({
      where: { roomId: invite.roomId, userId: null },
      orderBy: { number: 'asc' },
    });
    if (!vacant) throw INVALID_INVITE();

    // Atomic claim: only one concurrent joiner can fill the vacant Seat.
    const claimed = await tx.seat.updateMany({
      where: { id: vacant.id, userId: null },
      data: { userId, joinedAt: new Date() },
    });
    if (claimed.count === 0) throw INVALID_INVITE();

    await tx.invite.delete({ where: { id: invite.id } });
    await tx.room.update({ where: { id: invite.roomId }, data: { lastActivityAt: new Date() } });
    return {
      view: toView(await getMemberRoom(tx, invite.roomId, userId), userId),
      seatNumber: vacant.number,
    };
  });

  await publishSeatTaken(userId, view.id);
  await publishMemberJoined(view.id, userId, seatNumber);
  return view;
}

/** Replaces the Room's Invite. Any Member may do this while a Seat is vacant. */
export async function regenerateInvite(userId: string, roomId: string): Promise<IssuedInvite> {
  const invite = newInvite();
  await prisma.$transaction(async (tx) => {
    const room = await getMemberRoom(tx, roomId, userId);
    if (room.seats.every((s) => s.userId !== null)) {
      throw AppError.conflict('Room is full', 'ROOM_FULL');
    }
    await tx.invite.upsert({
      where: { roomId },
      create: { roomId, tokenHash: invite.tokenHash, expiresAt: invite.expiresAt },
      update: {
        tokenHash: invite.tokenHash,
        expiresAt: invite.expiresAt,
        createdAt: new Date(),
      },
    });
  });
  return { token: invite.token, expiresAt: invite.expiresAt };
}

/** Vacates the caller's Seat and revokes any outstanding Invite; deletes the Room if now empty. */
export async function leaveRoom(userId: string, roomId: string): Promise<void> {
  const { seatNumber, roomDeleted } = await prisma.$transaction(async (tx) => {
    const seat = await tx.seat.findFirst({ where: { roomId, userId } });
    const vacated = await tx.seat.updateMany({
      where: { roomId, userId },
      data: { userId: null, joinedAt: null },
    });
    if (!seat || vacated.count === 0) throw AppError.notFound('Room not found');

    const occupied = await tx.seat.count({ where: { roomId, userId: { not: null } } });
    if (occupied === 0) {
      await tx.room.delete({ where: { id: roomId } });
      return { seatNumber: seat.number, roomDeleted: true };
    }
    await tx.invite.deleteMany({ where: { roomId } });
    await tx.room.update({ where: { id: roomId }, data: { lastActivityAt: new Date() } });
    return { seatNumber: seat.number, roomDeleted: false };
  });

  publishMemberLeft(roomId, userId, seatNumber, roomDeleted);
}
