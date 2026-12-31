# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Aarti is a learning app with quizzes, articles, guides, helplines and an on-device chat, built as a monorepo with three main applications:
- **Mobile Client**: Exact app in Contract and TypeScript, offline-first (`apps/exact_client`)
- **Backend**: Node.js Express server with MongoDB for centralized data storage (Express 5, Mongoose 9)
- **Admin Client**: Next.js dashboard for managing quiz content and resources (Next 16, React 19)

## Common Commands

### Installing Dependencies

Install packages for all applications:
```bash
(cd apps/admin_client && npm i) && (cd apps/backend && npm i)
```

### Running Applications

**Backend Server:**
```bash
cd apps/backend
npm run build
npm run start
```

**Mobile App:**
```bash
cd apps/exact_client
exact dev web          # or: exact dev ios, exact dev android
```

**Admin Client:**
```bash
cd apps/admin_client
npm run dev
```

### Testing and Linting

**Mobile Client:**
```bash
cd apps/exact_client
exact check
exact test tests
```

**Admin Client Linting:**
```bash
cd apps/admin_client
npm run lint
```

**TypeScript Type Checking (admin client):**
```bash
npx tsc --noEmit
```

**Dependency Gate (from repo root):**
```bash
node scripts/check-unused-deps.mjs
```

### Verification Gates

A change is done when its gates exit 0, not when it compiles. Run the gate set for every app you touch:

- **exact_client:** `exact check`, `exact check ios`, `exact check android`, `exact check web`, `exact test tests`, `exact test tests-ios --target ios`
- **admin_client:** `npx tsc --noEmit`, `npm run lint`, `npm run build`
- **backend:** `npm run build`, `npm test`, then `node -e "require('./dist/app.js')"` must load without MongoDB
- **repo root:** `node scripts/check-unused-deps.mjs`

`scripts/check-unused-deps.mjs` fails when a dependency has no import evidence and no entry in its `TOOLING` keep-list. Use a dependency in source or justify it there. Rerun the gate after deletions; removing code can expose dependencies as unused.

### Check the Real App

For mobile changes, also run the app and use the screens you changed. `AGENTS.md` lists the rules.

## Architecture Overview

### Monorepo Structure

```
aarti-app/
├── apps/
│   ├── exact_client/      (Mobile app, Exact)
│   ├── backend/           (Express + MongoDB)
│   └── admin_client/      (Next.js + JWT auth)
├── types/                 (TypeScript interfaces for the admin client)
└── docs/                  (Setup and contributing guides)
```

### Mobile Client (Exact)

`apps/exact_client/README.md` lists what each file holds and how the chat works. In short:

- `app.contract` holds the routes, saved state and tab bar, and `screens/` has one file for each screen.
- `app.forma` holds the colours. Do not hardcode hex values in a view.
- `strings/` holds the English and Telugu text. Change both.
- `data/` holds the bundled quizzes, articles, guides, helplines and chat documents.
- `search.ts` finds the passage for a chat question, on the device. On iPhone an optional Gemma model can write a short answer below it.
- `modules/` holds native code for voice typing and Gemma.

Never invent helpline numbers or legal facts. `CORRECTIONS.md` lists what a lawyer still has to check, and `REMAINING.md` lists what is left before release.

### Backend (Node.js Express)

**Key Technologies:** Express 5, MongoDB, Mongoose 9, dotenv 17

**Architecture Pattern:** Routes → Controllers → Services → Models

**Directory Structure:**
- `index.ts` - Server entry point, starts on port 3002
- `app.ts` - Express app configuration
- `db.ts` - MongoDB connection (loads `.env` from the repository root via `dotenv.config({ path: "../../.env" })`)
- `routes.ts` - API endpoint definitions
- `controllers.ts` - Request handlers
- `services.ts` - Business logic
- `models/` - Mongoose schemas

**Request Flow:**
```
HTTP Request → Route → Controller → Service → Model → MongoDB
```

**Available Endpoints:**
- `POST /quiz` - Create quiz item
- `PUT /quiz/:id` - Update quiz item
- `DELETE /quiz/:id` - Delete quiz item
- `GET /quiz` - Get all quiz items
- `GET /quiz/topic/:topic` - Get items by topic
- `GET /quiz/:id` - Get single item
- `POST /resource` - Create resource
- `PUT /resource/:id` - Update resource
- `DELETE /resource/:id` - Delete resource
- `POST /resource/:id/publish` - Publish a resource
- `POST /resource/upload` - Upload a PDF (multipart) and create a resource
- `GET /resource` - Get all resources
- `GET /resource/title/:title` - Get a resource by title
- `GET /resource/:id` - Get a resource by id
- `GET /content` - Get published items; the only endpoint open without signing in

### Admin Client (Next.js)

**Key Technologies:** Next 16, shadcn/ui, React Hook Form, Tailwind 4, JWT (jose)

**Architecture Pattern:** App Router + JWT Authentication

**Directory Structure:**
- `app/` - Next.js App Router (file-based routing)
  - `layout.tsx` - Root layout with Header
  - `signin/page.tsx` - Login page
  - `quizzes/page.tsx` - Quiz management (protected)
  - `resources/page.tsx` - Resources management (protected)
  - `api/` - API routes for login/logout
- `proxy.ts` - Route protection using JWT (Next 16 proxy, formerly `middleware.ts`)
- `lib/auth.ts` - JWT encoding/decoding with jose
- `components/` - UI components (shadcn/ui)

**Authentication:**
- JWT tokens stored in `auth_token` cookie
- Tokens expire in 1 hour
- Proxy protects all routes except `/signin`
- Algorithm: HS256
- Login compares the password against `ADMIN_PASSWORD_HASH` (bcrypt) from `.env.local`; `JWT_SECRET` signs the token

## React Hooks Rules (Admin Client)

**CRITICAL:** Always follow the Rules of Hooks:

1. **Only call hooks at the top level** - Never inside loops, conditions, or nested functions
2. **Call hooks in the same order every render**
3. **All hooks must run before any early returns**

**Common Violation:**
```typescript
// ❌ WRONG - Early return before hooks
function Component({ showData }) {
  if (!showData) return null;
  const [data, setData] = useState([]); // May not be called every render
}
```

**Correct Pattern:**
```typescript
// ✅ CORRECT - All hooks at top level
function Component({ showData }) {
  const [data, setData] = useState([]); // Always called
  if (!showData) return null;
}
```

## Database Architecture

### Backend Database

**Location:** `apps/backend/db.ts`

**Connection:** MongoDB via Mongoose

**Models:**
- `QuizItem` - Quiz questions and metadata

**Connection String:** Stored in `.env` file (see `.env.example`)

## Service Layer Pattern

### Backend Services

Located in `apps/backend/services.ts`, containing business logic that sits between controllers and models.

**Pattern:**
```
Controller → Service → Model → Database
```

## Shared Types

**Location:** `types/index.ts`

TypeScript interfaces that the admin client uses for forms and API requests:

```typescript
export interface QuizItem {
  id: number;
  topic: string;
  title: string;
  question: string;
  options: string[];
  correctAnswer: string;
  feedback: string;
}
```

## Environment Setup

Each app reads its variables from its own file. See `AGENTS.md` for the same table with usage notes.

| Variable | File | Used by |
|----------|------|---------|
| `MONGODB_URI` | repo-root `.env` | backend (loaded via `../../.env`) |
| `JWT_SECRET` | `apps/admin_client/.env.local` | admin JWT signing |
| `ADMIN_PASSWORD_HASH` | `apps/admin_client/.env.local` | admin login (bcrypt hash) |
| `AARTI_CONTENT_URL` | `apps/exact_client/.env` | mobile content updates (off for now) |

Generate the admin password hash from `apps/admin_client`. Next.js expands `$` references inside `.env.local`, so the hash must have every `$` escaped as `\$` (the command below prints it pre-escaped):

```bash
node -e 'console.log(require("bcrypt").hashSync("your-password", 10).replaceAll("$", "\\$"))'
```

The mobile app is offline-first and runs without the backend or MongoDB.

## Important Patterns

### 1. Backend Modular Architecture
- Separate concerns: routes, controllers, services, models
- Controllers handle HTTP request/response
- Services contain business logic
- Models define database schema

### 2. JWT Authentication (Admin)
- Tokens created on successful login
- Stored in HTTP-only cookies
- Middleware validates on each protected route request
- Uses jose library for encoding/decoding

## Data Flow

### Quiz Data Flow Example:

1. **Admin creates quiz in Next.js app**
   - Form submission → API call to backend

2. **Backend stores in MongoDB**
   - Controller receives request → Service processes → Model saves

The mobile app does not read this yet. Its quizzes are bundled in `apps/exact_client/data/`, and content updates are off (see `apps/exact_client/REMAINING.md`).

## Documentation

- `apps/exact_client/README.md` - The mobile app: files, chat, features and commands
- `apps/exact_client/REMAINING.md` - What is left before release
- `docs/develop.md` - Contribution guide
- `docs/run-locally.md` - Local setup

## Key Files to Know

### Mobile Client
- `app.contract` - Routes, saved state and the tab bar
- `screens/` - One file for each screen
- `search.ts` - The chat's search
- `data/` - Bundled content

### Backend
- `index.ts` - Server entry point
- `routes.ts` - All API endpoints
- `services.ts` - Business logic

### Admin Client
- `app/layout.tsx` - Root layout with auth
- `proxy.ts` - Route protection
- `lib/auth.ts` - JWT utilities
