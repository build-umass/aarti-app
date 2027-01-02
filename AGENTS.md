# AGENTS.md

Guidance for coding agents working in this monorepo: what to verify before claiming that work is done, and the traps the codebase sets. `README.md` has the setup and the commands.

## Monorepo layout

- `apps/exact_client` - The mobile app, written in Contract for [Exact](https://exact.expo.dev). Read its `README.md` first.
- `apps/backend` - Express 5 + Mongoose 9 API on port 3002.
- `apps/admin_client` - Next 16 + React 19 dashboard with JWT cookie auth.
- `docs/` - Setup and contributing guides.

## Verification

A task is done when these steps pass, not when the code compiles. If you skip a step, say so.

### 1. Whole repo

Run from the repo root. Install first with `npm i` there and in `apps/admin_client` and `apps/backend`.

| Command | Checks |
|---------|--------|
| `npm run lint` | Oxlint, all three apps. See [Lint rules](#lint-rules) |
| `npm run format:check` | Oxfmt. `npm run format` fixes it. Markdown and `vocabulary.ts` are left alone |
| `npm run unused` | Knip: unused files, exports and packages. Run it after deletions |

### 2. Every app you touched

Run from the app's folder.

| App | Commands |
|-----|----------|
| exact_client | `exact check`, `exact check web`, `exact check ios`, `exact check android`, `exact test tests`, `exact test tests-ios --target ios`, `bun test tests`, `../../node_modules/.bin/tsc --noEmit -p .` |
| admin_client | `npx tsc --noEmit`, `JWT_SECRET=build-check-only npm run build` (the build stops without a secret; leave it out if `.env.local` has one) |
| backend | `npm run build`, `npm test`, then `node -e "require('./dist/app.js')"`, which must load without MongoDB |

`exact check` prints 8 warnings that were there before. Do not add any.

### 3. The real app, after a mobile change

Passing checks do not prove that the app behaves. Build it, then use the screens as a person would:

```bash
exact build ios --sdk simulator   # .exact/build/ios/simulator/Aarti.app
exact build android               # .exact/build/android/app.apk
```

Install over the older version, so that saved data is tested too. Then go through:

1. **Update:** the saved name, language, PIN and icon are still there.
2. **PIN:** a wrong one is refused, the right one opens the app, and Get help now opens from the lock screen. The app locks after 30 seconds away and after a restart.
3. **Chat:** "How do I file an FIR?" shows a passage, "my husband beats me" shows the help card first, and "Who won the cricket match?" says that nothing matches. Ask one in Telugu.
4. **Listen:** start it, then press Stop, switch tabs and press the X while it reads. The app must stay open.
5. **Quick exit:** the X shows the shopping list, and holding its title comes back.
6. **Back on Android:** on the first screen it leaves the app, and reopening within 30 seconds shows the same screen.
7. **Crashes:** there are none in `adb logcat -b crash` or `~/Library/Logs/DiagnosticReports`.

Traps:

- Open the Android app from its icon, or with `adb shell am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n <package>/<icon>`. Without the action and category, Back closes it and step 6 fails for no reason.
- Android screenshots are black, because the app blocks them. Read the screen with `adb shell uiautomator dump`.
- Never press Call on a helpline.
- Do not seed or change saved state another way than through the screens.
- Written answers need a 2.5 GB Gemma download on iPhone. Without it, check the passage and do not claim that written answers work.
- Stop only the servers, simulators and emulators that you started.

## Lint rules

`oxlint.config.ts` in the repo root covers all three apps. There is no ESLint and no config in the app folders.

It extends [`@cloudflare/oxlint-config`](https://github.com/cloudflare/oxlint-config), which is written to catch what coding agents tend to get wrong, and which lints with type information. On top of it:

| Rule | Setting | Why |
|------|---------|-----|
| `eslint/complexity` | at most 10 | Few branches in a function |
| `eslint/max-depth` | at most 3 | No deep nesting |
| `eslint/max-params` | at most 4 | |
| `typescript/no-explicit-any` | error | |
| `typescript/no-non-null-assertion` | error | No `!` |
| `typescript/consistent-type-assertions` | `never` | No `as`. Check the value, or fix its type |
| `typescript/no-unnecessary-condition` | error | No checks for what cannot happen |
| `typescript/switch-exhaustiveness-check` | error | A `switch` handles every kind |
| `eslint/curly` | off | One-line guards need no braces |
| `unicorn/prefer-string-replace-all` | off in `apps/exact_client` | `replaceAll` with a pattern is much slower in the phone app's script engine |

Fix the code instead of turning a rule off. If a rule has to go, turn it off in `oxlint.config.ts` with the reason beside it. Lint does not read `.contract`, Swift or Kotlin files: `exact check` and the builds cover those.

## Gotchas

**Mobile.**
- Colours live in `app.forma`. Do not hardcode hex values in a view.
- User-facing text lives in `strings/`, in English and Telugu. Change both.
- `data/documents.json` holds English (`content`) and Telugu (`te`) text. Keep the same blocks and lines in both, because search reads the English and shows the Telugu.
- Never invent helpline numbers or legal facts. See `CORRECTIONS.md`.
- `search.ts` decides who sees the help card. After changing it, compare old and new answers on many questions, not only the tests.
- Tests do not cover the native code in `modules/`. A shorter Listen for iPhone passed every check and crashed when a reading was stopped.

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
