# Derive the ETag from File identity, not content

The **Relay** never holds a whole **File**, so it cannot hash the content. The strong ETag is built from the **File**'s id, size and last-modified, and stays the same across a **Rebind**. A **Rebind** is accepted only when name, size and last-modified match, so the ETag can't silently point at different bytes. `If-Range` with a matching ETag yields `206`; a mismatch yields a full `200`.

## Considered Options

- **Content hash**: would need to read the whole file from the **Sender** first, defeating the pull-based design.
- **Weak ETag**: `If-Range` requires a strong validator, so resume would not work.

## Consequences

A **Sender** who swaps the local file for one with identical name, size and last-modified would serve different bytes under the same ETag. Per-**Chunk** hashes catch transport corruption only, not this. We accept the risk because both **Members** are trusted participants in one **Room**.
