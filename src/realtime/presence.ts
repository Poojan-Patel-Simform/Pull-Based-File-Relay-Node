import { MAX_SOCKETS_PER_USER, PRESENCE_GRACE_MS } from './realtime.config.js';

interface PresenceHooks {
  onOnline: (userId: string) => void;
  onOffline: (userId: string) => void;
}

/**
 * Tracks which Users are Online: at least one live socket, on any tab or device.
 * In memory only (ADR 0002). Offline is announced only after a grace period, and a
 * reconnect within it announces nothing.
 */
export class Presence {
  private readonly sockets = new Map<string, Set<string>>();
  /** Users the other Members currently see as Online. */
  private readonly visible = new Set<string>();
  private readonly timers = new Map<string, NodeJS.Timeout>();
  private hooks: PresenceHooks = { onOnline: () => undefined, onOffline: () => undefined };
  private stopped = false;

  setHooks(hooks: PresenceHooks): void {
    this.hooks = hooks;
  }

  isOnline(userId: string): boolean {
    return this.visible.has(userId);
  }

  /** Registers a socket. Returns the socket ids the caller must drop to stay under the cap. */
  connect(userId: string, socketId: string): string[] {
    let set = this.sockets.get(userId);
    if (!set) {
      set = new Set();
      this.sockets.set(userId, set);
    }
    set.add(socketId);

    const evicted: string[] = [];
    for (const id of set) {
      if (set.size <= MAX_SOCKETS_PER_USER) break;
      set.delete(id);
      evicted.push(id);
    }

    const pending = this.timers.get(userId);
    if (pending) {
      clearTimeout(pending);
      this.timers.delete(userId);
    }
    if (!this.visible.has(userId)) {
      this.visible.add(userId);
      this.hooks.onOnline(userId);
    }
    return evicted;
  }

  disconnect(userId: string, socketId: string): void {
    if (this.stopped) return;
    const set = this.sockets.get(userId);
    if (!set?.delete(socketId) || set.size > 0) return;
    this.sockets.delete(userId);

    const timer = setTimeout(() => {
      this.timers.delete(userId);
      if (this.sockets.has(userId)) return;
      this.visible.delete(userId);
      this.hooks.onOffline(userId);
    }, PRESENCE_GRACE_MS);
    timer.unref();
    this.timers.set(userId, timer);
  }

  /** For shutdown: cancels pending offline announcements. */
  stop(): void {
    this.stopped = true;
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
  }
}

export const presence = new Presence();
