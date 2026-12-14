# Walkthrough: Rooms + Realtime (Socket.IO) changes

A guide to every uncommitted change in the working tree. Read top to bottom; each part builds on the previous one.

---

## 0. The big picture in one minute

Before: users could register/login/logout. Nothing else.

Now, three new capabilities were added:

1. **Rooms** (HTTP API): a User creates a Room, picks a role (Sender or Receiver), gets an Invite token, a second User joins with it, either can leave.
2. **Realtime** (Socket.IO): connected clients get live pushes: "someone joined", "someone left", "X is online/offline".
3. **Glue**: logging out (or a Login expiring) kicks that Login's sockets, and the docs/ADRs were rewritten to match the decisions.

```
                 HTTP  /api/v1/rooms/*                 Socket.IO (websocket)
Browser ───────────────────────────────┐   ┌──────────────────────────────────── Browser
                                       ▼   ▼
                     routes → controller → service ──(after DB commit)──► rooms.events.ts
                                       │                                      │ io.to(room:<id>).emit(...)
                                       ▼                                      ▼
                                  Postgres (Prisma)                     src/realtime/* (io, presence, server)
```

The key rule: **the DB is the truth, sockets are only notifications.** Services write to Postgres first, then call a `publish*` function. If publishing fails, the HTTP request still succeeds.

---

## 1. Vocabulary decisions (docs only, but they drive the code)

Files: `GLOSSARY.md`, `docs/adr/0002`, `0003` (deleted), `0006`, `0007` (new), `0008` (new).

| Change                                                                    | Meaning                                                                                                                                                               |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Sender/Receiver is now a role of a _Seat_** (was: role per File)        | Whoever sits in Seat X is always the Sender (or Receiver) for the life of the Room. Only the Sender can register Files. ADR 0007.                                     |
| **Seat** has a fixed role                                                 | Room is created with 2 Seats of opposite roles. Leaving vacates the Seat but it keeps its role; the next joiner inherits it.                                          |
| **Room**                                                                  | Creator picks the role. No "owner". Room is deleted when the last Member leaves.                                                                                      |
| **Invite**                                                                | 24h expiry, one per Room, a new one replaces the old, any Member can issue one while a Seat is empty.                                                                 |
| **Online** (new term)                                                     | User has ≥1 live socket (any tab/device). Derived, never stored. Shown to others only after a 5s grace so reloads don't flicker.                                      |
| **Idle Room**                                                             | Clock starts at last disconnect/Transfer (the sweep itself is not written yet; only `lastActivityAt` is maintained).                                                  |
| **ADR 0003 deleted** (raw `ws`) → **ADR 0008** (Socket.IO for everything) | Chosen because Room events need reconnect/heartbeat/per-room fan-out. Trade-off recorded: Socket.IO hides `bufferedAmount`; revisit if the Sender byte path needs it. |
| ADR 0002 / 0006 / `originCheck.ts` / `auth.service.ts` comments           | Just the words "WebSocket" → "Socket.IO handshake". No behaviour change.                                                                                              |

---

## 2. Dependencies

`package.json` / `package-lock.json`

- `socket.io ^4.8.4`: the realtime library. The ~20 new lock entries (`engine.io`, `ws`, `socket.io-adapter`, `debug`, `ms`, …) are its transitive dependencies. Nothing to review there.
- `overrides: { "effect": "^3.22.6" }`: forces a newer version of `effect`, which is pulled in by another package (the lock shows it at 3.20.0 elsewhere). This is unrelated to Socket.IO; I can't tell from the diff why you added it (likely a security/audit fix). Worth confirming it was intentional.

---

## 3. Database (Prisma)

`prisma/schema.prisma` and `prisma/migrations/20261211093951_add_rooms/` (the SQL is just the generated form of the schema; `migration_lock.toml` is Prisma bookkeeping).

```
User 1───* Seat *───1 Room 1───0..1 Invite
```

| Model              | Important details                                                                                                                                                                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Room`             | `name` optional; `lastActivityAt` bumped on create/join/leave/last-disconnect (for the future idle sweep).                                                                                                                                              |
| `Seat`             | Created **two at a time** with the Room. `number` (1 or 2), `role` (`SENDER`/`RECEIVER`, fixed), `userId` **null = vacant**. `onDelete: SetNull` on user: deleting a User vacates the seat instead of deleting the Room. `onDelete: Cascade` from Room. |
| `Seat` constraints | `@@unique([roomId, number])`: only seats 1 and 2 exist per room. `@@unique([roomId, userId])`: a user can't hold both seats (NULLs don't collide in Postgres, so two vacant seats are fine).                                                            |
| `Invite`           | `roomId @unique` → at most one per Room. Only the **SHA-256 hash** of the token is stored (same idea as Logins), so a DB leak yields no usable invite.                                                                                                  |
| `SeatRole` enum    | `SENDER`, `RECEIVER`.                                                                                                                                                                                                                                   |

> Per your rule, I haven't run any `prisma migrate` command. The migration folder already exists in your tree.

---

## 4. The Rooms module (`src/modules/rooms/`)

Follows the same layered layout as `auth`: **routes → controller → service**, plus schemas, config, middleware.

### 4.1 `routes/rooms.routes.ts`

All routes run `requireJsonBody` then `requireAuth` (login required). Mounted at `/api/v1/rooms` in `src/routes.ts` (so `originCheck` also applies).

| Route              | Handler                  | Purpose                                       |
| ------------------ | ------------------------ | --------------------------------------------- |
| `POST /`           | `create`                 | Create room, returns `{ room, invite }` (201) |
| `GET /`            | `list`                   | My rooms                                      |
| `POST /join`       | `join` (+ `joinLimiter`) | Join with `{ token }`                         |
| `GET /:id`         | `get`                    | One room (404 if you're not a member)         |
| `POST /:id/invite` | `reinvite`               | New invite (201)                              |
| `POST /:id/leave`  | `leave`                  | Leave (204)                                   |

### 4.2 `schemas/rooms.schemas.ts` (Zod validation)

- create: `role` is `'sender' | 'receiver'`, `name` optional 1–50 chars.
- join: `token` must match `^[A-Za-z0-9_-]{43}$` (exactly what 32 random bytes in base64url look like, so garbage is rejected before touching the DB).
- `:id` must be a UUID.

### 4.3 `rooms.config.ts` and `middlewares/rooms.limiters.ts`

Constants: name max 50, max 10 rooms per user, invite TTL 24h, join limit 10 attempts / 15 min / IP. `joinLimiter` stops people brute-forcing invite tokens.

### 4.4 `controllers/rooms.controller.ts`

Thin: pull the user id from `req.auth`, validate input with `parse(...)`, call the service, send JSON. No logic.

### 4.5 `services/rooms.service.ts`: where the logic lives

Helpers (top of the file):

- `newInvite()`: 32 random bytes → base64url token + its SHA-256 hash + expiry. The raw token is returned to the client **once**; only the hash is stored.
- `toView()`: converts DB rows to the API shape, adds `yourRole`. Throws 404 if the caller isn't seated (so non-members can't even learn a room exists).
- `getMemberRoom()`: "load this room only if I hold a seat in it, else 404".
- `assertUnderRoomLimit()`: max 10 rooms per user (409 `ROOM_LIMIT_REACHED`).

Flows (each DB part is in a `$transaction`; publishing happens **after** it):

1. **`createRoom`**: checks limit, creates Room + Seat 1 (me, my chosen role, `joinedAt` now) + Seat 2 (vacant, opposite role) + Invite, all in one write. Then `publishSeatTaken`.
2. **`joinRoom`**: look up invite by hash → check not expired → refuse if already a member (`ALREADY_MEMBER`) → limit check → find vacant seat → **claim it with `updateMany where userId: null`** (an atomic compare-and-set so two simultaneous joiners can't both get the seat; the loser gets `INVALID_INVITE`) → **delete the invite** (single-use) → bump activity. Then `publishSeatTaken` (joiner) and `publishMemberJoined` (everyone in the room). Every failure is the same vague `Invalid or expired invite`, so attackers can't tell why.
3. **`regenerateInvite`**: member only; 409 `ROOM_FULL` if both seats are taken; `upsert` replaces the old invite (old link stops working).
4. **`leaveRoom`**: vacate my seat (`userId = null`). If nobody is left → delete Room (cascade removes seats/invite). Otherwise delete the outstanding invite (a leaver's old link shouldn't keep working) and bump activity. Then `publishMemberLeft`.
   - Consequence: after someone leaves, the remaining member must call `POST /:id/invite` to bring in a replacement.

---

## 5. The realtime layer (`src/realtime/`)

### 5.1 `realtime.config.ts`: tunables

5s presence grace; max 10 sockets per user; max message size = one 256 KiB chunk + 1 KiB header; handshake failure limit 10 / 15 min / IP.

### 5.2 `io.ts`: types + shared handle

- Defines the **event contract** (`ServerToClientEvents`): `rooms.snapshot`, `member.joined`, `member.left`, `room.deleted`, `member.online`, `member.offline`. This file is the best reference for what a frontend will receive.
- `setIo/getIo`: a module-level holder so other modules can publish without importing the server (avoids circular imports). `getIo()` is `null` before startup, so publishing is a safe no-op then.
- Three **channel (room) name** helpers, which are Socket.IO rooms, not your domain Rooms:
  - `user:<id>`: all of one user's tabs/devices
  - `login:<id>`: all sockets opened with one Login (used to kick on logout)
  - `room:<id>`: everyone in a domain Room

### 5.3 `presence.ts`: who is Online

A small in-memory class (fine per ADR 0002).

- `sockets`: userId → set of socket ids. `visible`: users the others currently _see_ as online. `timers`: pending "go offline" timers.
- `connect()`: adds the socket; if over 10 sockets, returns the oldest to be dropped; cancels any pending offline timer; if the user wasn't visible, marks visible and fires `onOnline`.
- `disconnect()`: removes the socket; only when the **last** one is gone does it start a 5s timer. If they reconnect in time, nothing is announced (that's the reload-without-flicker behaviour). If the timer fires, `onOffline`.
- `stop()`: cancels timers on shutdown.

### 5.4 `server.ts`: Socket.IO setup

- **Config**: websocket-only transport, no compression, size cap, no bundled client.
- **Handshake middleware** (runs for every connecting socket), in order:
  1. IP blocked? (too many recent failures) → reject.
  2. `Origin` header present and not allowed? → reject (same `isAllowedOrigin` as HTTP, because cookies are sent on cross-site websocket connects).
  3. `authenticate(cookie)` (the same function HTTP uses) fails → reject. Success stores `userId`/`loginId` on `socket.data`.
     Failures count against the IP (`clientIp` mirrors Express' `trust proxy: 1`).
- **On connection**:
  1. Register the `disconnect` handler _first, synchronously_ so a socket that drops mid-setup is still counted out.
  2. `presence.connect(...)`, dropping any evicted oldest sockets.
  3. Async: join `user:` + `login:` channels → look up the user's rooms → join each `room:` channel → send `rooms.snapshot` (full state). Joining the user channel _before_ reading rooms ensures a join happening at that moment isn't missed. On error, the socket is disconnected.
- **Presence hooks**: online → `publishPresence('member.online')`; offline → `publishPresence('member.offline')` + `touchRoomsOnDisconnect` (starts the idle clock).
- `disconnectLogin(loginId)`: kicks all sockets of one Login. `closeRealtime()`: used on shutdown.

### 5.5 `modules/rooms/realtime/rooms.events.ts`: the publishers

Called by the rooms service **after commit**; never throw (errors are logged).

- `buildSnapshot(userId)` / `roomIdsOf(userId)`: queries used on connect.
- `publishSeatTaken`: make all the user's live sockets join `room:<id>` and send them a fresh snapshot (covers create and join; the joiner's other tabs update too).
- `publishMemberJoined`: re-reads the seat (and verifies it still belongs to that user) then emits `member.joined` to the room.
- `publishMemberLeft`: emits `room.deleted` or `member.left` to the room (the leaver still hears it, including their other tabs), **then** removes the leaver's sockets from the channel.
- `publishPresence`: emits `member.online/offline` into each of the user's rooms.
- `touchRoomsOnDisconnect`: bumps `lastActivityAt` on all their rooms.
- Invite tokens are never put in events.

---

## 6. Wiring into existing code

| File                 | Change                                                                                                                   | Why                                                                                               |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `src/server.ts`      | `initRealtime(server)` after `listen`; `closeRealtime()` first in `shutdown`                                             | Attach Socket.IO to the same HTTP server; open websockets would otherwise block `server.close()`. |
| `src/routes.ts`      | mounts `/rooms`                                                                                                          | New API.                                                                                          |
| `auth.service.ts`    | `endLogin` now returns the deleted Login's **id** (or null); `purgeExpiredLogins` returns the **ids** instead of a count | So callers know which sockets to kick.                                                            |
| `auth.controller.ts` | `logout` calls `disconnectLogin(loginId)`                                                                                | Logging out must also close that Login's live sockets.                                            |
| `auth.sweep.ts`      | for each purged id → `disconnectLogin(id)`; log count = `ids.length`                                                     | Same for expired Logins.                                                                          |

---

## 7. End-to-end scenarios

**A creates a room, B joins**

1. A: `POST /rooms {role:'sender'}` → Room, Seat1 (A, SENDER), Seat2 (vacant, RECEIVER), Invite. Response includes the raw token. A's sockets join `room:<id>` and receive a snapshot.
2. A shares the token. B: `POST /rooms/join {token}` → B claims Seat2 (RECEIVER), invite is deleted.
3. B's sockets get a snapshot; A (in the room channel) gets `member.joined`.

**B closes the tab**: last socket gone → 5s timer → `member.offline` to A, and the room's `lastActivityAt` is bumped. If B reloads within 5s, nobody sees anything.

**B leaves**: Seat2 vacated (keeps RECEIVER), invite wiped, A gets `member.left`. A can call `/invite` to refill. If A also leaves, the Room is deleted and `room.deleted` is sent.

**A logs out**: Login row deleted, all sockets with that `login:<id>` are disconnected.

---

## 8. Things to be aware of (observations, not necessarily bugs)

- **Nothing here is tested or exercised yet**; I read the code but did not run it.
- The **Idle Room sweep** isn't implemented; only `lastActivityAt` is maintained (the schema comment says "will read it").
- `presence.ts` and `rooms.events.ts` import each other's world indirectly via `realtime/io.ts`; the `getIo()` holder is what keeps them from being circular.
- Account deletion isn't a feature yet, but `SetNull` means a deleted User would leave a vacant Seat rather than remove the Room.
- Presence is per-User, not per-Room: `publishPresence` tells every room the user is in.

## 9. Suggested reading order in your editor

1. `docs/adr/0007` and `0008` (the _why_)
2. `prisma/schema.prisma`
3. `rooms.service.ts` (the core logic)
4. `realtime/io.ts` (event list) → `presence.ts` → `server.ts` → `rooms.events.ts`
5. The small edits in `auth.*` and `server.ts`
