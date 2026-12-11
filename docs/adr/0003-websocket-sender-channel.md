# Use a raw WebSocket (`ws`) for the Sender channel, not SSE

The **Relay** talks to the **Sender** over one WebSocket per **Member**. Control messages (range request, cancel, credit grant, errors) are JSON text frames; chunk data are binary frames with a small fixed header (type, request id, chunk index) followed by the raw payload. The **Receiver** side stays plain HTTP (200/206) so browsers handle Range, seeking and resume natively.

## Considered Options

- **SSE**: one-way, so every chunk the **Sender** returns would need its own HTTP POST; text-only (base64 adds ~33% on multi-GB files); no channel for credit-based backpressure; competes for the browser's per-origin connection limit.
- **Socket.IO**: hides `bufferedAmount`, frame size and `maxPayload`, which this project needs explicit control over.
- **All-binary or all-JSON framing**: all-JSON needs base64 chunks; all-binary makes control messages harder to debug for no gain.
