# Aarti

Aarti is a learning app with quizzes, articles, step-by-step guides, helplines and a chat that answers from documents stored on the phone, in English and Telugu. It is a monorepo with three apps:

| App | Path | Stack | Default port |
|-----|------|-------|--------------|
| Mobile client | `apps/exact_client` | [Exact](https://exact.expo.dev), for iOS, Android and web | |
| Backend | `apps/backend` | Express 5, Mongoose 9, MongoDB | 3002 |
| Admin client | `apps/admin_client` | Next 16, React 19, Tailwind 4, JWT auth | 3000 |

The mobile app is offline-first: its content is bundled and the chat searches it on the device. The backend holds quizzes and resources for the admin dashboard. `types/index.ts` holds the interfaces that the admin client imports.

## Prerequisites

- Node.js 20+ and npm
- For the mobile app: the Exact CLI and its TypeScript tools ([start guide](https://exact.expo.dev/docs/start.md)), plus Xcode for iOS or the Android SDK for Android

## Install

```bash
(cd apps/admin_client && npm i) && (cd apps/backend && npm i)
```

## Environment variables

Each app reads its own variables from a different file.

**Backend.** Create `.env` in the repository root (the backend loads it with `dotenv.config({ path: "../../.env" })`):

```
MONGODB_URI=<your-mongodb-connection-string>
JWT_SECRET=<the same random string as in the admin client>
ADMIN_ORIGIN=<the admin site's address; http://localhost:3000 when unset>
```

Without `JWT_SECRET`, or with a different one, the backend refuses every admin request. Only `GET /content`, which holds published items, is open to anyone. The sign-in cookie is `SameSite=Strict` and belongs to one host name, so serve the admin site and the backend from the same host (different ports or paths are fine), over HTTPS.

**Admin client.** Create `.env.local` in `apps/admin_client`:

```
JWT_SECRET=<random-string>
ADMIN_PASSWORD_HASH=<bcrypt hash of your admin password>
```

Generate the password hash from the admin folder. The output already escapes `$` for env files, because Next.js expands `$` references inside `.env.local` and would otherwise corrupt the hash:

```bash
node -e 'console.log(require("bcrypt").hashSync("your-password", 10).replaceAll("$", "\\$"))'
```

**Mobile client.** It needs no keys. `AARTI_CONTENT_URL` in `apps/exact_client/.env` turns on content updates; leave it off for now, for the reasons in `apps/exact_client/REMAINING.md`.

## Run

Mobile:

```bash
cd apps/exact_client
exact dev web          # or: exact dev ios, exact dev android
```

Backend:

```bash
cd apps/backend
npm run build
npm run start         # serves on port 3002, requires MONGODB_URI
```

Admin:

```bash
cd apps/admin_client
npm run dev           # serves on port 3000
```

## Checks

Run these from each app folder unless noted.

| Check | Command | Where |
|-------|---------|-------|
| Mobile compile | `exact check`, then `exact check ios`, `android` and `web` | `apps/exact_client` |
| Types (admin) | `npx tsc --noEmit` | `apps/admin_client` |
| Backend build | `npm run build` | `apps/backend` |
| Mobile tests | `exact test tests` | `apps/exact_client` |
| Mobile tests (iOS) | `exact test tests-ios --target ios` | `apps/exact_client` |
| Tests (backend) | `npm test` | `apps/backend` |
| Lint (admin) | `npm run lint` | `apps/admin_client` |
| Production admin build | `npm run build` | `apps/admin_client` |
| Dependency gate | `node scripts/check-unused-deps.mjs` | repo root |

The dependency gate fails when a package in any `package.json` has no import evidence in its app's source and no entry in the script's keep-list.

## Verify in the app

After changing the mobile app, use it the way a person would on the platforms you changed. A full pass covers onboarding, a quiz answer, an article and a guide, a chat question that finds a passage and one that does not, Get help now, and the X that hides the app. Never press Call on a helpline while testing.

## More documentation

- `apps/exact_client/README.md`: how the mobile app is built, and its commands
- `apps/exact_client/REMAINING.md`: what is left before release
- `docs/run-locally.md` and `docs/develop.md`: local setup and contributing
- `CLAUDE.md` and `AGENTS.md`: conventions for agents and contributors
