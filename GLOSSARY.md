# Pull-Based File Relay

A live file-sharing service for two people in a **Room**. A **Receiver** can preview or download a **File** while it still sits on the **Sender**'s device; the **Relay** pulls only the requested bytes and never stores the file.

## Language

### People and access

**User**:
A person with an account who must be logged in to do anything.
_Avoid_: Account, customer

**Login**:
A server-recorded authenticated state of a **User** on one device, identified by a secret token. A **User** can hold many at once; it ends on logout or after 30 days without use.
_Avoid_: Session (taken by **Room** and **Transfer** vocabulary), auth token

**Relay**:
The Express server that sits between **Sender** and **Receiver** and passes bytes through without storing them.
_Avoid_: Server (when you mean the role), backend, proxy

**Room**:
A private space holding at most two **Members**, in which the **Sender** shares **Files** with the **Receiver**. The creator picks which role to take; there is no special "owner" afterwards. When the last **Member** leaves, the **Room** is deleted.
_Avoid_: Session, channel, group

**Member**:
A **User**'s participation in a **Room**, occupying one **Seat**.
_Avoid_: Participant, peer

**Online**:
A **Member** whose **User** has at least one live connection to the **Relay**, on any tab or device. It is derived from live connections and is not stored. A **Member** is shown **Online** or offline to the other **Member** only after a short grace period, so a page reload does not flicker.
_Avoid_: Present, connected (when you mean the **Member**'s status)

**Idle Room**:
A **Room** with no **Online** **Member** and no **Transfer** for a configured period (default 7 days), counted from the last disconnect or **Transfer**; it and its contents are deleted.
_Avoid_: Expired room (a **Room** never expires; only its **Invite** does)

**Seat**:
One of the two positions (1 or 2) in a **Room**; a **Member** holds exactly one. Each **Seat** carries a fixed role, **Sender** or **Receiver**, set when the **Room** is created; the two **Seats** always hold opposite roles. A **Seat** can be vacated and refilled, and keeps its role.
_Avoid_: Slot

**Invite**:
A link carrying a long random token, which lets a second **User** become a **Member** of a **Room**. Expires (default 24 hours), and stops working once the second **Seat** is taken or when a new **Invite** replaces it. Any **Member** can issue a new **Invite** while a **Seat** is empty. The joiner takes the empty **Seat**, and its role.
_Avoid_: Share link, join link

### Sharing

**File**:
Metadata (name, size, last-modified) registered by a **Member** for a file that stays on that **Member**'s device.
_Avoid_: Upload, attachment

**Sender**:
The role of the **Seat** that shares **Files** in a **Room**; only the **Sender** can register a **File**. Fixed for the life of the **Room**, not a kind of **User**.
_Avoid_: Uploader, host

**Receiver**:
The role of the other **Seat**, whose **Member** requests bytes of the **Sender**'s **Files**. Fixed for the life of the **Room**, not a kind of **User**.
_Avoid_: Downloader, client

**Transfer**:
One **Receiver** HTTP request for (a range of) one **File**. A video the **Receiver** seeks through produces many **Transfers**.
_Avoid_: Download, stream, session

**Interactive Transfer**:
A **Transfer** serving a preview, a seek or a ZIP listing; gets a larger share of **Credits** than a **Bulk Transfer**.
_Avoid_: Priority transfer, foreground

**Bulk Transfer**:
A **Transfer** serving a full-file download; slowed, never starved, by **Interactive Transfers**.
_Avoid_: Background transfer

**Chunk**:
A fixed-size (256 KiB) slice of a **File**, the unit of hashing, caching and **Credit** accounting.
_Avoid_: Block, packet, part

**Credit**:
Permission, granted by the **Relay** to a **Sender**, to send one more **Chunk** for a **Transfer**.
_Avoid_: Token, window

**Rebind**:
Re-attaching a re-picked local file to an existing **File** after the **Sender** reloads the page; accepted only when name, size and last-modified match.
_Avoid_: Re-upload, reconnect
