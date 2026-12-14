# Run the Relay as a single process

The Socket.IO connection registry, in-flight **Transfers**, credit state and the LRU chunk cache all live in one process's memory. We deliberately do not design for multiple Relay instances (no Redis, no sticky sessions, no cross-node routing); horizontal scaling is out of scope. This keeps the byte path between **Sender** and **Receiver** a plain in-process stream pipeline, which is the point of the project.

## Consequences

- A Relay restart drops every live connection; **Senders** reconnect and **Receivers** retry (see **Rebind** for page reloads).
- The idle-**Room** sweep runs inside the same process.
