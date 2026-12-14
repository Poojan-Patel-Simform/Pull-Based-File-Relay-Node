import type { Server as HttpServer, IncomingMessage } from 'node:http';
import { Server } from 'socket.io';
import { logger } from '../core/logger.js';
import { isAllowedOrigin } from '../middlewares/originCheck.js';
import { authenticate } from '../modules/auth/services/auth.service.js';
import {
  buildSnapshot,
  publishPresence,
  roomIdsOf,
  touchRoomsOnDisconnect,
} from '../modules/rooms/realtime/rooms.events.js';
import { getIo, loginChannel, roomChannel, setIo, userChannel, type RelayServer } from './io.js';
import { presence } from './presence.js';
import {
  HANDSHAKE_FAIL_MAX_PER_IP,
  HANDSHAKE_FAIL_WINDOW_MS,
  MAX_SOCKET_MESSAGE_BYTES,
} from './realtime.config.js';

const failures = new Map<string, { count: number; resetAt: number }>();

/** Mirrors Express's `trust proxy: 1`: the last X-Forwarded-For hop, else the socket address. */
function clientIp(req: IncomingMessage): string {
  const forwarded = req.headers['x-forwarded-for'];
  const header = Array.isArray(forwarded) ? forwarded.join(',') : forwarded;
  const last = header?.split(',').pop()?.trim();
  return last ?? req.socket.remoteAddress ?? 'unknown';
}

function isBlocked(ip: string): boolean {
  const entry = failures.get(ip);
  if (!entry) return false;
  if (entry.resetAt <= Date.now()) {
    failures.delete(ip);
    return false;
  }
  return entry.count >= HANDSHAKE_FAIL_MAX_PER_IP;
}

function recordFailure(ip: string): void {
  const now = Date.now();
  const entry = failures.get(ip);
  if (!entry || entry.resetAt <= now) {
    failures.set(ip, { count: 1, resetAt: now + HANDSHAKE_FAIL_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

type HandshakeSocket = Parameters<Parameters<RelayServer['use']>[0]>[0];

async function handshake(socket: HandshakeSocket, next: (err?: Error) => void): Promise<void> {
  const ip = clientIp(socket.request);
  if (isBlocked(ip)) {
    next(new Error('Too many attempts, try again later'));
    return;
  }
  const origin = socket.handshake.headers.origin;
  if (origin !== undefined && !isAllowedOrigin(origin)) {
    recordFailure(ip);
    next(new Error('Origin not allowed'));
    return;
  }
  try {
    const ctx = await authenticate(socket.handshake.headers.cookie);
    if (!ctx) {
      recordFailure(ip);
      next(new Error('Unauthorized'));
      return;
    }
    socket.data.userId = ctx.user.id;
    socket.data.loginId = ctx.loginId;
    next();
  } catch (err) {
    logger.error({ err }, 'Socket handshake failed');
    next(new Error('Internal error'));
  }
}

/** Attaches Socket.IO to the HTTP server (ADR 0008). Sockets authenticate with the Login cookie. */
export function initRealtime(httpServer: HttpServer): RelayServer {
  const io: RelayServer = new Server(httpServer, {
    transports: ['websocket'],
    perMessageDeflate: false,
    maxHttpBufferSize: MAX_SOCKET_MESSAGE_BYTES,
    serveClient: false,
  });
  setIo(io);

  io.use((socket, next) => {
    void handshake(socket, next);
  });

  presence.setHooks({
    onOnline: (userId) => {
      void publishPresence(userId, 'member.online');
    },
    onOffline: (userId) => {
      void publishPresence(userId, 'member.offline');
      void touchRoomsOnDisconnect(userId);
    },
  });

  io.on('connection', (socket) => {
    const { userId, loginId } = socket.data;

    // Registered first and synchronously, so a socket that drops mid-setup is still counted out.
    socket.on('disconnect', () => {
      presence.disconnect(userId, socket.id);
    });

    for (const evictedId of presence.connect(userId, socket.id)) {
      io.sockets.sockets.get(evictedId)?.disconnect(true);
    }

    // The user channel is joined before the Room list is read, so a concurrent join is never missed.
    void (async () => {
      try {
        await socket.join([userChannel(userId), loginChannel(loginId)]);
        const roomIds = await roomIdsOf(userId);
        if (roomIds.length > 0) await socket.join(roomIds.map(roomChannel));
        socket.emit('rooms.snapshot', { rooms: await buildSnapshot(userId) });
      } catch (err) {
        logger.error({ err, userId }, 'Failed to set up socket');
        socket.disconnect(true);
      }
    })();
  });

  return io;
}

/** Ends every Socket.IO connection that was opened with this Login (logout or expiry). */
export function disconnectLogin(loginId: string): void {
  getIo()?.in(loginChannel(loginId)).disconnectSockets(true);
}

/** For shutdown: drops all sockets so `server.close` can finish. */
export function closeRealtime(): void {
  presence.stop();
  getIo()?.disconnectSockets(true);
}
