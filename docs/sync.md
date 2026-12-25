# Synchronization of documents

JabRef synchronizes a library in "pull-merge-push cycles".
The protocol is described at <https://devdocs.jabref.org/code-howtos/remote-storage-jabdrive.html>; this page describes what the server offers for it.

## Revisions

Each document has a revision (`Document.revision`): a `generation` and a `hash`.
The generation starts at 1 and is increased by the server with each change of the document.
The hash is computed by the server over the stored document.

## Pull

`User.changes(first, after)` returns the documents changed after the checkpoint `after`, oldest change first, together with the checkpoint to continue with (`pageInfo.endCursor`).
Without `after`, all documents are returned.

An edge whose `node` is `null` is a tombstone: the document with the `id` of the edge has been deleted.

The checkpoint consists of the modification date of a document and its id.
The server sets the modification date of each change and makes it later than the one of every other change.
Thus, changes are serialized (by a database lock), and a client cannot set `lastModified` itself.

## Push

- `addUserDocument` adds a document to the library of the current user.
  The client may generate the `id` (a CUID).
  Then, adding the same document again - because the answer got lost - is refused with a revision conflict instead of creating a duplicate.
- `updateUserDocument` changes a document.
- `deleteUserDocument` deletes a document and leaves a tombstone.
  Deleting a deleted document changes nothing.

`updateUserDocument` and `deleteUserDocument` take the `generation` the change is based on.
If the document has another generation by now, nothing is changed and the error has the code `REVISION_CONFLICT`; its extension `revision` is the current revision.
The client then pulls, merges, and pushes again.
Without `generation`, the change is applied to whatever is stored.

Only the documents of the current user can be changed.

## Fields

A document has typed properties (title, authors, journal, ...), but not for everything a BibTeX entry can contain, and not for every type of entry.
What the typed properties do not cover is stored as it is written in the BibTeX entry: `Document.fields`, set by `fields` of `addUserDocument` and `updateUserDocument`.

- An entry that is neither a journal article, nor a proceedings article, nor a thesis is added as `other`; its type is the field `entrytype`.
- If a typed property does not reproduce a field exactly - for example an author written as "Donald E. Knuth" becomes the person "Knuth, Donald E." - the client also sends the field as written.
  A client reading the document takes the value given in `fields`.

This way, an entry written to the server comes back as it was written.

An update carries the whole document: lists (citation keys, keywords, authors), the pages and the journal that are left out are removed, so a client sends every property it knows - `null` for what the entry does not have.
Only `fields` are kept if an update leaves them out: a client that does not know them must not remove what another client stored there.

## Not done yet

- The hash cannot be computed by a client, so a client cannot recognize that a change on the server is the change it made itself.
- A tombstone keeps the content of the deleted document and is kept forever.
- Groups are not synchronized.
