# AGENTS.md

Guidance for coding agents working in this monorepo. `CLAUDE.md` covers the same commands and architecture in more depth; this file lists what an agent must verify before claiming work is done, and the traps the codebase sets.

## Monorepo layout

- `apps/exact_client` - The mobile app, written in Contract for [Exact](https://exact.expo.dev). Read its `README.md` first.
- `apps/backend` - Express 5 + Mongoose 9 API on port 3002.
- `apps/admin_client` - Next 16 + React 19 dashboard with JWT cookie auth.
- `types/index.ts` - Interfaces (`QuizItem`, `Resource`) imported by the admin client.
- `scripts/check-unused-deps.mjs` - Dependency gate (see Verification).
- `docs/` - Setup and contributing guides.

## Verification gates

Run the gate for every app you touch. A task is done when its gates exit 0, not when the code compiles.

| App | Gates (run from the app folder) |
|-----|--------------------------------|
| exact_client | `exact check`, `exact check ios`, `exact check android`, `exact check web`, `exact test tests`, `exact test tests-ios --target ios` |
| admin_client | `npx tsc --noEmit`, `npm run lint`, `npm run build` |
| backend | `npm run build`, `npm test`, then `node -e "require('./dist/app.js')"` must load without MongoDB |

From the repo root, `node scripts/check-unused-deps.mjs` must also exit 0. The script fails when any dependency lacks import evidence or a keep-list entry. Adding a dependency means either using it in source or justifying it in the script's `TOOLING` map. Removing code can expose a dependency as unused; rerun the gate after deletions.

Linting is oxlint and formatting is oxfmt, configured in the admin client and the backend (`.oxlintrc.json`, `.oxfmtrc.json`). Both have `lint`, `lint:fix`, `format`, and `format:check` scripts. oxfmt is configured but not yet applied repo-wide, so `format:check` fails until the one-time reformat lands; that work is a follow-up.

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

**Admin.**
- `cookies()` and `headers()` are async in Next 16. Await them.
- Linting runs through oxlint (`.oxlintrc.json`); there is no ESLint config to edit.
- Login compares against `ADMIN_PASSWORD_HASH`, a bcrypt hash from `.env.local`. Next expands `$` references in env files; store the hash with every `$` escaped as `\$` or login fails with 401 even when the hash matches.

**Backend.**
- `controllers.ts` handlers send responses without returning the `Response` object. @types/express 5 types `RequestHandler` as returning `void | Promise<void>`.
- The backend loads `.env` from the repo root, not from `apps/backend`.
- Do not log `MONGODB_URI` or request bodies.

## Environment

| Variable | File | Used by |
|----------|------|---------|
| `MONGODB_URI` | repo-root `.env` | backend |
| `JWT_SECRET` | `apps/admin_client/.env.local` | admin auth |
| `ADMIN_PASSWORD_HASH` | `apps/admin_client/.env.local` | admin login |
| `AARTI_CONTENT_URL` | `apps/exact_client/.env` | mobile content updates (off for now) |

The mobile app is offline-first and never needs the backend or MongoDB to run.
