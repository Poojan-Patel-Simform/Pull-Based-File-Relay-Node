# Authenticate with server-side Logins in an HttpOnly cookie, not JWTs

A **User** proves who they are with an opaque random token held in an `HttpOnly`, `SameSite=Lax` cookie. The **Relay** stores only the SHA-256 hash of that token in Postgres as a **Login**, so a database leak does not yield usable credentials. Passwords are hashed with the built-in `crypto.scrypt`. The auth module adds no third-party packages. The same `authenticate(cookieHeader)` function serves HTTP requests and the WebSocket upgrade of the **Sender** channel (ADR 0003).

## Considered Options

- **Stateless JWT plus refresh token**: its main benefit, no per-request lookup, is worth little for a single process (ADR 0002) that already queries Postgres. Logout and password changes could not revoke access immediately, and hand-rolling JWT signing is easy to get wrong.
- **`SameSite=Strict` cookie**: an **Invite** link opened from a chat app would arrive logged out, so we use `Lax` plus an `Origin` check on non-GET requests.

## Consequences

- Every authenticated request costs one indexed lookup. Expiry is extended at most once per hour to avoid a write per request.
- CSRF is handled by `SameSite=Lax`, the `Origin` check and JSON-only bodies, not by tokens.
- The WebSocket upgrade must run the same `Origin` check, since cookies are sent on cross-site upgrades.
