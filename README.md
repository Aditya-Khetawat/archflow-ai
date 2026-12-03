# ArchFlow AI

[![CI](https://github.com/Aditya-Khetawat/archflow-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/Aditya-Khetawat/archflow-ai/actions/workflows/ci.yml)

**A real-time collaborative canvas for system design, with an AI architect that edits the diagram alongside your team.**

**[Open the live demo](https://archflow-ai-architect.vercel.app/demo)**: a real shared canvas, read-only, no account needed.

![Asking the AI architect for a Redis cache: the change arrives as a proposal on the canvas, then one click applies it](docs/images/ai-proposal.gif)

*A real run, sped up while the model thinks: the AI proposes a cache and a rename, highlighted on the canvas, and Apply lands both as one undoable step.*

Describe a system in plain English. An AI agent plans the change as structured tool calls, validates it against the current graph, and applies it to a shared canvas that every collaborator sees update live. When the design settles, generate a Markdown technical spec from the canvas and the conversation that produced it.

[![The public demo: a URL shortener architecture the AI architect designed, beside the conversation that produced it](docs/images/demo-canvas.png)](https://archflow-ai-architect.vercel.app/demo)

## Features

- **Collaborative canvas:** six node shapes, labeled edges, live cursors and presence, multi-user undo/redo (React Flow + Liveblocks).
- **AI architect:** natural-language edits to the diagram. Changes to existing work arrive as a preview (added, changed and removed parts highlighted on the canvas) that an editor applies or discards; applied changes can still be undone with *Undo last AI change*. Fresh designs are auto-laid out, with edges routed between facing sides. Falls back across Gemini models when one is rate-limited, overloaded or slow.
- **Version history:** autosaves every 10 minutes while people edit, named versions, and a version before every AI change. Preview any version and restore it for everyone; a restore is one undo step and saves the current canvas first.
- **Spec generation:** a Markdown spec built from the canvas plus the design conversation, stored per project with preview and download.
- **Team chat and sharing:** a shared chat per project; invite collaborators by email as editors or viewers. Viewers get a read-only canvas (enforced by Liveblocks, not just the UI) and can export but not edit, chat, run the AI or restore versions. Only owners manage access.
- **Starter templates:** microservices, event-driven, CI/CD.
- **Works on phones:** the AI workspace and version history open as bottom sheets, and the toolbar collapses to icons.
- **Export and import:** download a diagram as PNG, editable vector SVG or Mermaid (or copy the Mermaid), and paste a Mermaid flowchart to rebuild it on the canvas with automatic layout.

## Tech stack

| Layer | Choice |
|---|---|
| App | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, shadcn/ui |
| Auth | Clerk |
| Realtime | Liveblocks (CRDT storage, presence) + React Flow |
| Background jobs | Trigger.dev v4 |
| AI | Google Gemini via the Vercel AI SDK (tool calling) |
| Data | PostgreSQL + Prisma 7 |
| Quality | Vitest, Playwright, ESLint, GitHub Actions, structured JSON logs |

How the pieces fit together, the security model and the main design decisions are in **[ARCHITECTURE.md](ARCHITECTURE.md)**.

## Running locally

Requires Node.js 22 and accounts for Clerk, Liveblocks, Trigger.dev, Google AI Studio and a Postgres database.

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

   # Postgres: the staging database, never production (see ARCHITECTURE.md → Environments)
   DATABASE_URL=

   # Liveblocks
   NEXT_PUBLIC_LIVEBLOCKS_PUBLIC_KEY=
   LIVEBLOCKS_SECRET_KEY=

   # Trigger.dev (use the Development environment's key locally)
   TRIGGER_PROJECT_REF=
   TRIGGER_SECRET_KEY=

   # Gemini (optional: GEMINI_MODELS=model-a,model-b overrides the fallback list)
   GOOGLE_GENERATIVE_AI_API_KEY=

   # Optional: only needed to read specs and canvases saved before they moved to Postgres/Liveblocks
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
   npx trigger.dev@4.9.1 dev --env-file .env.local
   ```

   Keep the CLI version equal to `@trigger.dev/sdk` in `package.json`; the same goes for `trigger.dev deploy`.

Open http://localhost:3000.

Preview deployments (every branch except `main`) run against a shared staging database and Trigger.dev preview branches; see [ARCHITECTURE.md → Environments](ARCHITECTURE.md#environments) for how they're wired and the one-time setup.

### Public demo

`/demo` shows one project read-only to anyone, signed in or not. Create it with the seed script, passing the Clerk user ID that should own it, then set `DEMO_PROJECT_ID` to the ID it prints:

```bash
npx tsx --env-file=.env.local scripts/seed-demo.ts <owner-clerk-user-id>
```

The owner keeps full edit access through the normal editor. Everyone in the demo room appears anonymously, but treat its whole room as public: the canvas, AI conversation and team chat are all readable by visitors.

The live demo's diagram was designed by the AI architect itself. To rebuild it from that conversation (the prompts are in the script), with a Trigger.dev worker running for your key's environment:

```bash
npx tsx --env-file=.env.local scripts/demo-conversation.ts
```

It saves the current canvas as a version before the first rebuild, clears the board, sends each prompt through the real `design-agent` task and applies what the AI proposes.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Next.js dev server |
| `npm test` | Unit and route tests (Vitest) |
| `npm run test:e2e` | End-to-end tests in a real browser (Playwright; see below) |
| `npm run typecheck` | Generates route types, then `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm run build` | Production build |

CI runs typecheck, lint, unit tests and a build on every push and pull request.

### End-to-end tests

The Playwright suite signs in as a dedicated Clerk test user and drives the real app: creating projects, templates and undo, team chat, two browsers editing the same canvas, AI proposals, version history, export and import, viewer roles, phone layouts and accessibility (axe). Every test also fails on any Content Security Policy violation. It needs the dev server's environment plus a test user in your Clerk development instance:

```bash
E2E_CLERK_USER_EMAIL="someone+clerk_test@example.com"   # +clerk_test: Clerk's test-address convention
E2E_CLERK_USER_PASSWORD=
```

Then run `npx playwright install chromium` once and `npm run test:e2e`. Tests create and delete their own projects.

## Project structure

```
app/            Pages and API routes (projects, sharing, specs, AI, Liveblocks auth)
components/     Editor UI: canvas, AI panel, dialogs; ui/ holds shadcn primitives
hooks/          Client hooks (project actions and sharing, keyboard shortcuts)
lib/            Access checks, rate limiting, Gemini fallback, diagram layout, canvas snapshots and versions, room messages, logging
scripts/        One-off scripts (demo seeding)
trigger/        Trigger.dev tasks: design agent and spec generator
prisma/         Schema and migrations
types/          Shared canvas types
e2e/            Playwright end-to-end tests
```
