# Pick response content type from a server-side extension allowlist

The **Relay** ignores any MIME type the **Sender** declares. It maps the file extension through an allowlist (video, audio, image, text, PDF) and serves those `inline`. Everything else, and always HTML and SVG, is served as `attachment` with `application/octet-stream`. Every response carries `X-Content-Type-Options: nosniff`. The **Receiver** can force `attachment` with `?download=1`.

The **Relay** never holds a whole **File**, so it cannot sniff content, and a **Sender**-controlled MIME type would let one **Member** run script in the other's browser session. The allowlist plus `nosniff` is the only rule that stays safe without content inspection.
