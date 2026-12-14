# Use Socket.IO for every realtime channel, including the Sender byte path

The **Relay** uses Socket.IO for all realtime traffic: Room events (membership and **Online** changes) and the **Sender** channel that carries control messages and **Chunks**. It runs with `transports: ['websocket']`, `perMessageDeflate` off and `maxHttpBufferSize` just above one **Chunk** plus its header. Backpressure comes from **Credits**, not from socket buffering. One stack gives reconnect, acks and per-**Room** channels without hand-written code. The **Receiver** side stays plain HTTP (200/206) so browsers handle Range, seeking and resume natively.

## Considered Options

- **Raw `ws` for the Sender channel, as in the earlier decision**: full control of `bufferedAmount`, frame size and `maxPayload`, and no packet envelope around binary frames. We dropped it because Room events needed reconnect, heartbeat and per-**Room** fan-out, which we would have hand-written, and two stacks (`ws` for bytes, something else for events) was worse than one.
- **SSE**: one-way, so every **Chunk** the **Sender** returns would need its own HTTP POST; text-only; competes for the browser's per-origin connection limit.

## Consequences

- Socket.IO does not expose `bufferedAmount` in its public API. If the Sender channel work shows it is needed, revisit this decision (a new ADR) before moving to `ws`.
- Binary **Chunks** carry Socket.IO's packet envelope on top of our own header.
- Sockets authenticate with the **Login** cookie and the `Origin` check from ADR 0006. Ending a **Login** disconnects its sockets.
- The in-memory adapter is enough because of ADR 0002.
