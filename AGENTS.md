# AGENTS.md

Guidance for coding agents working in this monorepo: what to verify before claiming that work is done, and the traps the codebase sets. `README.md` has the setup and the commands.

## Monorepo layout

- `apps/exact_client` - The mobile app, written in Contract for [Exact](https://exact.expo.dev). Read its `README.md` first.
- `apps/backend` - Express 5 + Mongoose 9 API on port 3002.
- `apps/admin_client` - Next 16 + React 19 dashboard with JWT cookie auth.
- `docs/` - Setup and contributing guides.

## Verification gates

Run the gate for every app you touch. A task is done when its gates exit 0, not when the code compiles.

| App | Gates (run from the app folder) |
|-----|--------------------------------|
| exact_client | `exact check`, `exact check ios`, `exact check android`, `exact check web`, `exact test tests`, `bun test tests`, `exact test tests-ios --target ios` |
| admin_client | `npx tsc --noEmit`, `npm run build` |
| backend | `npm run build`, `npm test`, then `node -e "require('./dist/app.js')"` must load without MongoDB |

From the repo root, `npm run lint`, `npm run format:check` and `npm run unused` must also exit 0. They cover all three apps.

- **Lint** is oxlint with Cloudflare's preset (`oxlint.config.ts`). It refuses `any`, casts, `!`, a `switch` that misses a case, and functions with many branches. Fix the code instead of turning a rule off.
- **Unused** is Knip (`knip.json`). Removing code can leave a package or an export unused, so run it after deletions.

### Check the real app

A passing compile does not prove that the app behaves. After a mobile change, run it with `exact dev web`, `exact dev ios` or `exact dev android` and drive the real screens.

- Stop only a server this run started.
- Tap and type as a person would. Do not seed or change saved state another way.
- Confirm that saved state survives a restart.
- Never press Call on a helpline.
- Gemma answers need a 2.5 GB download on iPhone. Without it, check that chat shows the matching passage, and do not claim that written answers work.

## Gotchas

**Mobile.**
- Colours live in `app.forma`. Do not hardcode hex values in a view.
- User-facing text lives in `strings/`, in English and Telugu. Change both.
- `data/documents.json` holds English (`content`) and Telugu (`te`) text. Keep the same blocks and lines in both, because search reads the English and shows the Telugu.
- Never invent helpline numbers or legal facts. See `CORRECTIONS.md`.
- `search.ts` decides who sees the help card. After changing it, compare old and new answers on many questions, not only the tests.
- Passing tests say nothing about `modules/`. After changing native code, run the app: a shorter Listen for iPhone passed every check and crashed when a reading was stopped.

**Admin.**
- `cookies()` and `headers()` are async in Next 16. Await them.
- Hooks run at the top level of a component, before any early return.
- Sign-in and sign-out are server actions in `app/actions.ts`. `proxy.ts` guards the pages.
- Login compares against `ADMIN_PASSWORD_HASH`, a bcrypt hash from `.env.local`. Next expands `$` references in env files; store the hash with every `$` escaped as `\$` or login fails with 401 even when the hash matches.

**Backend.**
- All routes are in `app.ts`. To refuse a request, throw a `Refusal`; one handler at the end answers it.
- Only `GET /content` is open without signing in. Routes above `requireAdmin` in `app.ts` are public, so add new ones below it.
- The backend loads `.env` from the repo root, not from `apps/backend`.
- Do not log `MONGODB_URI` or request bodies.

## Environment

| Variable | File | Used by |
|----------|------|---------|
| `MONGODB_URI` | repo-root `.env` | backend |
| `JWT_SECRET` | repo-root `.env` and `apps/admin_client/.env.local`, the same value | backend, admin |
| `ADMIN_ORIGIN` | repo-root `.env` | backend: the admin site's address |
| `ADMIN_PASSWORD_HASH` | `apps/admin_client/.env.local` | admin login |
| `AARTI_CONTENT_URL` | `apps/exact_client/.env` | mobile content updates (off for now) |

The mobile app is offline-first and never needs the backend or MongoDB to run.
