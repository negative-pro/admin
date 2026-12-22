# Architecture

- `apps/web` contains the React cockpit, Tailwind styles, local shadcn/ui primitives and hash routes. The document declares English and LTR. Layout uses logical CSS where appropriate. A translation catalog can be added when translations are implemented.
- `packages/shared` defines Zod schemas, content permissions and the content lifecycle. UTC ISO strings cross the repository boundary. A selected IANA time zone drives display and date entry.
- `apps/publisher` reserves local publisher configuration. Future YouTube OAuth remains local.

The browser demo stores submissions and activity together as a local storage snapshot. The repository validates writes, applies mock roles and blocks duplicate fingerprints across active submissions. IndexedDB stores original media blobs and retains source files after replacement or deletion. The browser inspects readable formats and hashes fixed-size chunks for exact duplicate detection. Progress is simulated. Seed records have preview thumbnails and fictional video references.

Scheduling controls can update a demo record with a confirmed upload. Schedule confirmation and publication each have their own fields. The browser has no action that uploads to YouTube or marks a video as published. Media preferences and thumbnail approval are stored for later workflows.

Firebase mode uses Google Authentication and listens to the signed-in UID’s membership document. Firestore rules require a verified Google identity whose email matches the roster entry. Browser clients cannot write the roster. Personal preferences sync per account, and the administrator controls the shared default time zone.

The Firestore adapter reads content and activity in real time. Transactions compare revisions, set server timestamps and write an append-only audit event tied to the content revision. Rules also require the audit event and protect media references and confirmed publishing fields. Unconfirmed schedule requests remain metadata. Firebase mode accepts drafts without media and never simulates an upload. Demo mode is development-only, and production requires Firebase configuration. See [Firebase setup](FIREBASE_SETUP.md).

Before Phase 2B, confirm uploader identity, Drive ownership, access for both people and the local publisher, storage quota and which OAuth scope supports the selected Drive layout.

Demo thumbnail sources are [Alpine](https://images.unsplash.com/photo-1519681393784-d120267933ba), [Camera](https://images.unsplash.com/photo-1516035069371-29a1b244cc32), [Travel](https://images.unsplash.com/photo-1500530855697-b586d89ba3ee), [Forest](https://images.unsplash.com/photo-1511497584788-876760111969) and [Coffee](https://images.unsplash.com/photo-1495474472287-4d71bcdd2085) from Unsplash.
