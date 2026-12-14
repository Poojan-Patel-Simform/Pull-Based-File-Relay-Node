import { prisma } from '../../../core/db.js';
import { logger } from '../../../core/logger.js';
import type { SeatRole } from '../../../generated/prisma/client.js';
import {
  getIo,
  roomChannel,
  userChannel,
  type RoomSnapshot,
  type SeatPayload,
} from '../../../realtime/io.js';
import { presence } from '../../../realtime/presence.js';

/**
 * Publishes Room events to connected Members. Every function is called after the
 * database change has committed, and never throws: a failed push must not fail the
 * request that already succeeded. Events never carry Invite tokens.
 */

function roleName(role: SeatRole): 'sender' | 'receiver' {
  return role === 'SENDER' ? 'sender' : 'receiver';
}

interface SeatRow {
  number: number;
  role: SeatRole;
  user: { id: string; displayName: string } | null;
}

function toSeatPayload(s: SeatRow): SeatPayload {
  return {
    number: s.number,
    role: roleName(s.role),
    member: s.user
      ? { id: s.user.id, displayName: s.user.displayName, online: presence.isOnline(s.user.id) }
      : null,
  };
}

/** Every Room the User holds a Seat in, with who sits where and who is Online. */
export async function buildSnapshot(userId: string): Promise<RoomSnapshot[]> {
  const rooms = await prisma.room.findMany({
    where: { seats: { some: { userId } } },
    orderBy: { lastActivityAt: 'desc' },
    select: {
      id: true,
      name: true,
      seats: {
        orderBy: { number: 'asc' },
        select: {
          number: true,
          role: true,
          user: { select: { id: true, displayName: true } },
        },
      },
    },
  });
  return rooms.map((r) => ({ id: r.id, name: r.name, seats: r.seats.map(toSeatPayload) }));
}

export async function roomIdsOf(userId: string): Promise<string[]> {
  const seats = await prisma.seat.findMany({ where: { userId }, select: { roomId: true } });
  return seats.map((s) => s.roomId);
}

/** A User created or joined a Room: subscribe their live sockets and resync them. */
export async function publishSeatTaken(userId: string, roomId: string): Promise<void> {
  const io = getIo();
  if (!io) return;
  try {
    io.in(userChannel(userId)).socketsJoin(roomChannel(roomId));
    io.to(userChannel(userId)).emit('rooms.snapshot', { rooms: await buildSnapshot(userId) });
  } catch (err) {
    logger.error({ err, roomId }, 'Failed to publish room snapshot');
  }
}

export async function publishMemberJoined(
  roomId: string,
  userId: string,
  seatNumber: number,
): Promise<void> {
  const io = getIo();
  if (!io) return;
  try {
    const seat = await prisma.seat.findUnique({
      where: { roomId_number: { roomId, number: seatNumber } },
      select: {
        number: true,
        role: true,
        user: { select: { id: true, displayName: true } },
      },
    });
    if (seat?.user?.id !== userId) return;
    io.to(roomChannel(roomId)).emit('member.joined', { roomId, seat: toSeatPayload(seat) });
  } catch (err) {
    logger.error({ err, roomId }, 'Failed to publish member.joined');
  }
}

/** Notifies the Room (including the leaver's other tabs) first, then unsubscribes the leaver. */
export function publishMemberLeft(
  roomId: string,
  userId: string,
  seatNumber: number,
  roomDeleted: boolean,
): void {
  const io = getIo();
  if (!io) return;
  const channel = roomChannel(roomId);
  if (roomDeleted) {
    io.to(channel).emit('room.deleted', { roomId });
  } else {
    io.to(channel).emit('member.left', { roomId, seatNumber, userId });
  }
  io.in(userChannel(userId)).socketsLeave(channel);
}

/** Tells the Rooms a User sits in that they went Online or offline. */
export async function publishPresence(
  userId: string,
  event: 'member.online' | 'member.offline',
): Promise<void> {
  const io = getIo();
  if (!io) return;
  try {
    for (const roomId of await roomIdsOf(userId)) {
      io.to(roomChannel(roomId)).emit(event, { roomId, userId });
    }
  } catch (err) {
    logger.error({ err, userId, event }, 'Failed to publish presence');
  }
}

/** The User's last socket dropped for good: the Idle Room clock starts here (not on connect). */
export async function touchRoomsOnDisconnect(userId: string): Promise<void> {
  try {
    await prisma.room.updateMany({
      where: { seats: { some: { userId } } },
      data: { lastActivityAt: new Date() },
    });
  } catch (err) {
    logger.error({ err, userId }, 'Failed to update room activity');
  }
}
