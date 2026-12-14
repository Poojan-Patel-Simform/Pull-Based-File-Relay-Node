import type { Server } from 'socket.io';

export interface SeatPayload {
  number: number;
  role: 'sender' | 'receiver';
  member: { id: string; displayName: string; online: boolean } | null;
}

export interface RoomSnapshot {
  id: string;
  name: string | null;
  seats: SeatPayload[];
}

export interface ServerToClientEvents {
  /** The caller's full Room state; replaces whatever the client holds. Sent on every connect. */
  'rooms.snapshot': (payload: { rooms: RoomSnapshot[] }) => void;
  'member.joined': (payload: { roomId: string; seat: SeatPayload }) => void;
  'member.left': (payload: { roomId: string; seatNumber: number; userId: string }) => void;
  'room.deleted': (payload: { roomId: string }) => void;
  'member.online': (payload: { roomId: string; userId: string }) => void;
  'member.offline': (payload: { roomId: string; userId: string }) => void;
}

export interface SocketData {
  userId: string;
  loginId: string;
}

export type RelayServer = Server<
  Record<string, never>,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;

let current: RelayServer | null = null;

export function setIo(io: RelayServer): void {
  current = io;
}

/** Null until `initRealtime` has run, so publishers are harmless no-ops before then. */
export function getIo(): RelayServer | null {
  return current;
}

export const userChannel = (userId: string): string => `user:${userId}`;
export const loginChannel = (loginId: string): string => `login:${loginId}`;
export const roomChannel = (roomId: string): string => `room:${roomId}`;
