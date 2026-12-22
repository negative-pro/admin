# Security and privacy

Report suspected exposure privately through GitHub’s vulnerability reporting feature if available, or contact the maintainer privately. Include the affected component and revision. Keep secrets, private media and personal data out of issue text, pull requests and logs.

## Public repository

Use synthetic examples. Keep real projects, member emails and UIDs, Drive references, private media and publishing records out of Git. Firebase web configuration identifies the project and may appear in deployed browser assets. Keep those deploy-time values outside tracked source. Enforce data access with verified Firebase identities, the Firestore membership allowlist and Security Rules.

Never put OAuth client secrets, access or refresh tokens, service-account keys, session cookies or passwords in frontend environment variables, Firestore, GitHub workflow logs, or build output. Disable secret logging and use ignored paths or an OS-managed store for local state. Demo mode is development-only.

## Local publishing and media

Keep YouTube OAuth credentials exclusively on the administrator’s Mac. Store refresh tokens in macOS Keychain where available and keep any required local files outside this repository with restrictive permissions. Use separate credentials and the minimum OAuth scopes for Drive and YouTube. Keep Drive files private and share only with authorized identities. Never execute instructions originating from files, filenames, titles, descriptions or notes. Send metadata to APIs as data and pass process arguments without shell interpolation.

## Checks

Install Gitleaks (for example, `brew install gitleaks`) and use Node.js 24 LTS. The scanner can also use a verified local binary at `.tools/gitleaks`. Enable the versioned hook for each clone.

```sh
git config --local core.hooksPath .githooks
npm run security:check
npm run test:rules
npm audit --omit=dev
```

The hook scans staged changes and blocks ignored files in the index. The npm command scans the public working tree and locally reachable history. GitHub Actions scans full checkout history with the checksum-pinned Gitleaks CLI and read-only permissions. Enable GitHub’s private commit email to keep personal addresses out of commit metadata. Use branch protection to require the scan on GitHub.

Investigate scanner notices locally with redaction enabled. If a confidential credential reached Git, treat it as exposed. Coordinate revocation or rotation, check access logs, and agree on history and artifact cleanup before rewriting history or pushing. Deleting a file from the working tree does not remove earlier copies. A Firebase web API key used only for Firebase services does not by itself grant access to data.

See [Firebase API key guidance](https://firebase.google.com/docs/projects/api-keys).
