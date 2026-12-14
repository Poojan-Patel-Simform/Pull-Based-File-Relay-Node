/** An offline event waits this long, so a page reload or brief network drop does not flicker. */
export const PRESENCE_GRACE_MS = 5_000;

/** A User holds at most this many live sockets; the oldest is dropped when one more connects. */
export const MAX_SOCKETS_PER_USER = 10;

/** One Chunk (256 KiB) plus room for the frame header (ADR 0008). */
export const MAX_SOCKET_MESSAGE_BYTES = 256 * 1024 + 1024;

/** Rejected handshakes per client IP, so Logins cannot be guessed. */
export const HANDSHAKE_FAIL_WINDOW_MS = 15 * 60 * 1000;
export const HANDSHAKE_FAIL_MAX_PER_IP = 10;
