# YouTube Publishing Cockpit

A demo workspace for collecting YouTube videos and Shorts, reviewing submissions and tracking publishing.

## Run locally

Use Node.js 24 LTS and npm.

```sh
npm ci
npm run dev
```

Open the URL Vite prints. Use the account menu to switch between demo roles. The dashboard starts with sample submissions. Drafts, activity and preferences use local storage. New source videos and thumbnails use IndexedDB. Use the localhost URL for browser media fingerprinting.

```sh
npm run typecheck
npm run lint
npm test
npm run build
npm run preview
```

The static web output is in `apps/web/dist`. The app uses hash routing and a relative asset base for GitHub Pages. Development defaults to demo mode. Production requires Firebase configuration. See [Firebase setup](docs/FIREBASE_SETUP.md) for running the emulators, testing rules and configuring a project.

See [Architecture](docs/ARCHITECTURE.md), [Roadmap](docs/ROADMAP.md) and [Security and privacy](SECURITY.md).
