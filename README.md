# ArchFlow AI

[![CI](https://github.com/Aditya-Khetawat/archflow-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/Aditya-Khetawat/archflow-ai/actions/workflows/ci.yml)

**A real-time collaborative canvas for system design, with an AI architect that edits the diagram alongside your team.**

**[Open the live demo](https://archflow-ai-three.vercel.app/demo)**: a real shared canvas, read-only, no account needed.

![The public demo: a URL shortener architecture on the ArchFlow canvas](docs/images/demo-canvas.png)

Describe a system in plain English. An AI agent plans the change as structured tool calls, validates it against the current graph, and applies it to a shared canvas that every collaborator sees update live. When the design settles, generate a Markdown technical spec from the canvas and the conversation that produced it.

## Features

- **Collaborative canvas:** six node shapes, labeled edges, live cursors and presence, multi-user undo/redo (React Flow + Liveblocks).
- **AI architect:** natural-language edits to the diagram, applied atomically and reversible with *Undo last AI change*. Falls back across Gemini models on rate limits and timeouts.
- **Spec generation:** a Markdown spec built from the canvas plus the design conversation, stored per project with preview and download.
- **Sharing:** invite collaborators by email; only owners can manage access.
- **Starter templates:** microservices, event-driven, CI/CD.

## Tech stack

| Layer | Choice |
|---|---|
| App | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, shadcn/ui |
| Auth | Clerk |
| Realtime | Liveblocks (CRDT storage, presence) + React Flow |
| Background jobs | Trigger.dev v4 |
| AI | Google Gemini via the Vercel AI SDK (tool calling) |
| Data | PostgreSQL + Prisma 7, Vercel Blob for spec files |
| Quality | Vitest, ESLint, GitHub Actions |

How the pieces fit together, the security model and the main design decisions are in **[ARCHITECTURE.md](ARCHITECTURE.md)**.

## Running locally

Requires Node.js 22 and accounts for Clerk, Liveblocks, Trigger.dev, Google AI Studio, a Postgres database and Vercel Blob.

1. Install dependencies (this also generates the Prisma client):

   ```bash
   npm install
   ```

2. Create `.env.local`:

   ```bash
   # Clerk
   NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
   CLERK_SECRET_KEY=
   NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
   NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up

   # Postgres
   DATABASE_URL=

   # Liveblocks
   NEXT_PUBLIC_LIVEBLOCKS_PUBLIC_KEY=
   LIVEBLOCKS_SECRET_KEY=

   # Trigger.dev (use the Development environment's key locally)
   TRIGGER_PROJECT_REF=
   TRIGGER_SECRET_KEY=

   # Gemini (optional: GEMINI_MODELS=model-a,model-b overrides the fallback list)
   GOOGLE_GENERATIVE_AI_API_KEY=

   # Vercel Blob (spec files)
   BLOB_READ_WRITE_TOKEN=

   # Optional: public read-only demo at /demo (see below)
   DEMO_PROJECT_ID=
   ```

3. Apply the database migrations. The Prisma CLI reads `DATABASE_URL` from the environment or `.env`:

   ```bash
   npx prisma migrate deploy
   ```

4. Run the app and the Trigger.dev worker in two terminals:

   ```bash
   npm run dev
   npx trigger.dev@latest dev --env-file .env.local
   ```

Open http://localhost:3000.

### Public demo

`/demo` shows one project read-only to anyone, signed in or not. Create it with the seed script, passing the Clerk user ID that should own it, then set `DEMO_PROJECT_ID` to the ID it prints:

```bash
npx tsx --env-file=.env.local scripts/seed-demo.ts <owner-clerk-user-id>
```

The owner keeps full edit access through the normal editor. Everyone in the demo room appears anonymously, but treat its whole room as public: the canvas, AI conversation and team chat are all readable by visitors.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Next.js dev server |
| `npm test` | Vitest suite |
| `npm run typecheck` | Generates route types, then `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm run build` | Production build |

CI runs typecheck, lint, tests and a build on every push and pull request.

## Project structure

```
app/            Pages and API routes (projects, sharing, specs, AI, Liveblocks auth)
components/     Editor UI: canvas, AI panel, dialogs; ui/ holds shadcn primitives
hooks/          Client hooks (autosave, project actions, keyboard shortcuts)
lib/            Server helpers: access checks, rate limiting, Gemini fallback, canvas snapshots, demo config
scripts/        One-off scripts (demo seeding)
trigger/        Trigger.dev tasks: design agent and spec generator
prisma/         Schema and migrations
types/          Shared canvas types
```
