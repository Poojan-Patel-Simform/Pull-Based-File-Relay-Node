# Fix the Sender/Receiver role to the Seat for the Room's life

When a **User** creates a **Room** they choose to be the **Sender** or the **Receiver**. That role belongs to their **Seat**, not to the **User** and not to individual **Files**. The other **Seat** gets the opposite role. Roles never change, and a **Seat** that is vacated and refilled keeps its role, so the next joiner gets whatever role is missing. Only the **Sender** can register **Files**. The creator has no special status afterwards: any **Member** can issue a new **Invite** while a **Seat** is empty, and the **Room** is deleted when the last **Member** leaves.

Earlier the glossary defined **Sender** and **Receiver** as a role per **File**, so either **Member** could share.

## Considered Options

- **Role per File (bidirectional Room)**: more flexible, but the creator's "I want to send / receive" choice would mean nothing, and every authorisation check would have to look up who registered which **File**.
- **Role bound to the creator**: breaks when the creator leaves and someone else must be invited; the replacement would need an arbitrary role.

## Consequences

- To share in the other direction, **Users** must create a new **Room**.
- Authorisation is a single check against the **Seat**'s role.
- Role lives on the **Seat**, so it survives a **Member** leaving and being replaced.
