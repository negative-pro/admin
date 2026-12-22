# Firebase setup

Phase 2A supports Google sign-in and shared metadata drafts. Use the Firebase Spark plan and the default Firestore Standard database. Drive uploads and YouTube publishing are later phases.

## Verify locally with emulators

Install Node.js 24 LTS and JDK 25. Set `JAVA_HOME` and put its `bin` on your `PATH` if needed.

```sh
npm ci
npm run test:rules
npm run emulators
```

In a second terminal, set `VITE_COCKPIT_MODE=emulator` in `apps/web/.env.local` and run `npm run dev`. Use the Google popup to create a fictional account. It will see Access denied until enrolled. Open the Emulator UI at `http://127.0.0.1:4000`, copy the UID from Authentication, and add the membership document described below in the emulator Firestore. Use only fictional accounts and records here. Data resets on emulator shutdown. Switch to `VITE_COCKPIT_MODE=demo` for the original browser-only workflow.

## Configure the Firebase project

1. In the [Firebase Console](https://console.firebase.google.com/), choose **Add project**. Pick a project name and project ID, keep the Spark plan, and finish setup. Analytics is optional. Under **Project settings → General → Your apps**, select **Web**, register the app, and copy these four entries from the SDK configuration into the ignored `apps/web/.env.local` file:

   | Firebase config property | Environment variable |
   | --- | --- |
   | `apiKey` | `VITE_FIREBASE_API_KEY` |
   | `authDomain` | `VITE_FIREBASE_AUTH_DOMAIN` |
   | `projectId` | `VITE_FIREBASE_PROJECT_ID` |
   | `appId` | `VITE_FIREBASE_APP_ID` |

   Set `VITE_COCKPIT_MODE=firebase`. These four values are public web configuration. Keep service-account keys, OAuth client secrets, private account information and tokens outside Git. Set the same five variables in the environment that runs Vite for a future production build. [Firebase web setup](https://firebase.google.com/docs/web/setup)

2. Open **Security → Authentication → Get started → Sign-in method → Google**. Enable Google, enter the public-facing project name and choose the project support email, then save. Leave other providers disabled. [Google provider setup](https://firebase.google.com/docs/auth/web/google-signin)

3. Open **Databases & Storage → Firestore → Create database**. Choose **Standard edition**, keep the database ID `(default)`, select the desired data location, and start in **Production mode**. Leave its default deny-all rules in place until the reviewed rules are ready. [Firestore setup](https://firebase.google.com/docs/firestore/quickstart)

4. Under **Authentication → Settings → Authorized domains**, add the exact host for the future GitHub Pages site, such as `YOUR-OWNER.github.io`, or its custom hostname. Enter the hostname without a scheme, port, or repository path. For a real-Google smoke test in a separate Firebase development project, add `localhost` and open Vite on that hostname. Keep localhost out of the production project's authorized domains. [Authorized domains](https://firebase.google.com/docs/auth/faq-and-troubleshooting)

5. Enroll the two users. Each signs in once on an authorized origin to create a Firebase Authentication user. The app denies workspace access until enrollment. In **Authentication → Users**, confirm the Google provider and copy each UID and exact email. In **Firestore → Data**, open or start collection `members`. For each account, create a document with its Firebase **UID as the document ID**, plus these two string fields:

   | Field | Administrator document | Content Manager document |
   | --- | --- | --- |
   | `email` | Exact verified Admin Google email | Exact verified Content Manager Google email |
   | `role` | `ADMIN` | `CONTENT_MANAGER` |

   Add and revoke membership through the console using an authorized project operator account. To revoke access, delete the membership document. An unknown Google user may create a Firebase Auth account by signing in, but cannot access workspace data.

6. After reviewing and approving the rules deployment, run the commands below from the repository root. Replace the placeholder with your actual Firebase project ID. The command deploys only Firestore rules.

   ```sh
   npx firebase login
   npx firebase deploy --only firestore:rules --project YOUR_FIREBASE_PROJECT_ID
   ```

   On the authorized app origin, confirm the two accounts can see a shared draft and that the Content Manager lacks admin controls. Confirm a third account sees **Access denied**. [Firestore rules deployment](https://firebase.google.com/docs/firestore/security/get-started)

You need to supply a project name and ID, Firestore location, project support email, authorized hostname, the four web config values, and the two Google email/UID pairs. There is no credential file to provide to the app.

## Prepare a GitHub Pages deployment

The expected project-site URL is `https://negative-pro.github.io/admin/`. The manual **Deploy GitHub Pages** workflow uses the GitHub Pages base path (`/admin/` by default). Navigation uses hash routes, so a link such as `/admin/#/library` loads from the same entry page.

1. In GitHub, open **Settings → Pages** and choose **GitHub Actions** as the source.
2. Open **Settings → Secrets and variables → Actions → Variables** and add `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, and `VITE_FIREBASE_APP_ID` using the public web app configuration above. The workflow sets Firebase mode.
3. Confirm `negative-pro.github.io` is authorized in Firebase Authentication and that the browser key allows requests from the Pages origin.
4. When publication is approved, run **Actions → Deploy GitHub Pages → Run workflow** on the default branch. Ordinary pushes run the secret scan and leave Pages unpublished.
