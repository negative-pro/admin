# Roadmap

| Phase | Progress | Scope |
| --- | --- | --- |
| 1 · Demo cockpit | Complete | Workspace setup, shared validation, responsive pages, demo roles, sample data, local persistence, simulated media upload, scheduling views and audit history |
| 2A · Firebase workspace | Implemented and emulator-verified | Google sign-in, membership roles, synchronized Firestore drafts, settings and activity, security rules |
| 2B · Drive media | Pending | Confirm ownership, sharing and storage quota, then implement resumable Google Drive uploads and previews |
| 3 · Local publisher | Pending | Local commands, OAuth, FFprobe, private uploads, scheduling, reconciliation, duplicate protection and retry recovery |
| 4 · Workflow extensions | Pending | Thumbnail generation with explicit permission, advanced scheduling and reporting |

Cloud activation is pending. Follow [Firebase setup](FIREBASE_SETUP.md) to create the project and enroll the two accounts. Phase 2B needs an agreed Drive ownership, access and storage quota model.
