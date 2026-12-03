# Architecture

ArchFlow is a Next.js app with three external systems doing the heavy lifting: **Liveblocks** for realtime collaboration, **Trigger.dev** for durable AI jobs, and **Postgres** (via Prisma) for ownership and metadata. This document explains how they fit together and why.

## System overview

```mermaid
flowchart LR
    Browser -- "HTTPS (Clerk session)" --> Next[Next.js routes]
    Browser <-- "WebSocket (room token)" --> LB[(Liveblocks room)]
    Next -- "access checks, metadata" --> PG[(Postgres)]
    Next -- "trigger task" --> TR[Trigger.dev worker]
    TR -- "plan via tool calls" --> Gemini
    TR -- "read & mutate storage" --> LB
    TR -- "spec .md" --> Blob[(Vercel Blob)]
    TR -- "spec record" --> PG
```

| Concern | Lives in | Why |
|---|---|---|
| Who owns a project, who it's shared with | Postgres `Project`, `ProjectCollaborator` | Relational, queried on every request |
| The canvas, team chat and AI conversation | Liveblocks room storage (CRDT) | Concurrent edits merge without conflicts; presence and cursors come for free. This is the live copy of the canvas; version history keeps point-in-time copies, never a second live store. |
| AI runs | Trigger.dev tasks, tracked in `TaskRun` | Generation takes 10–60 s, longer than a serverless request should live; runs are durable and observable |
| Canvas versions | Postgres `CanvasVersion` (flow JSON + metadata) | History must not slow down opening a room, so it stays out of room storage; one row per version with counts and a content hash for cheap listing and dedupe |
| Generated specs | Postgres (`ProjectSpec.content`) | A few kilobytes of Markdown per spec; storing it with its metadata means one write and no second service in the critical path. Older specs are still read from Vercel Blob. |

A project's ID is also its Liveblocks room ID.

## Security model

- **Roles** (`lib/project-access.ts`): the owner, editors and viewers. `getAccessibleProject` returns the caller's role; viewers get a Liveblocks `READ_ACCESS` token, so their storage writes are rejected by Liveblocks itself, and every route that changes something (AI runs, specs, saving and restoring versions, autosave) refuses them with 403. The UI hides those controls, but nothing relies on that.

Every route resolves the caller with Clerk, then checks project access in Postgres (`lib/project-access.ts`) before touching anything else.

- **Realtime access:** `/api/liveblocks-auth` checks access, then issues an access token scoped to that one room (`prepareSession` + `allow(room, FULL_ACCESS)`). Nothing is stored on the Liveblocks side, so removing a collaborator takes effect when their token expires.
- **AI routes** (`/api/ai/design`, `/api/ai/spec`) verify access to the room, validate input with zod, and reserve a rate-limit slot before starting a task.
- **Rate limiting** (`lib/rate-limit.ts`): 15 AI runs per user per 10 minutes. A transaction takes a per-user Postgres advisory lock, counts recent `TaskRun` rows and inserts a pending row, so parallel requests can't all slip through. The route confirms the row with the real run ID, or releases it if the task fails to start.
- **Spec input is built server-side** from room storage, capped in size, never taken from the client.
- **Public demo:** the project named by `DEMO_PROJECT_ID` is the one exception. Anyone who isn't a member gets a read-only token for that room alone, and `/demo` renders the canvas with every editing path disabled. Without the env var, every room is private.
- **IDs are generated server-side.** Deleting a project also deletes its room, blobs and run records.
- **Content Security Policy** (`proxy.ts`): Clerk's middleware issues a fresh nonce per request, and `script-src` allows only `'strict-dynamic'` plus that nonce, so injected markup can't run scripts; Next.js and `ClerkProvider dynamic` stamp the nonce on every script they render. `connect-src` allows Clerk, Liveblocks (HTTPS and WebSocket) and Trigger.dev realtime; `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`. Styles stay `'unsafe-inline'` because React Flow and Clerk set inline style attributes. The trade-off: pages render per request instead of statically. Every E2E test fails on a CSP violation (`e2e/fixtures.ts`).

## The AI design agent

`trigger/design-agent.ts` → `runDesignAgent(payload, deps)`:

1. Read the room's current canvas and describe it to the model compactly (one line per node and connection).
2. Ask Gemini for a plan expressed as **tool calls** (`addNode`, `addEdge`, `moveNode`, `deleteNode`, …). The tools have no `execute`; the model only plans.
3. Validate the plan against the graph (an edge must point at a node that exists or is being added).
4. Arrange it (`lib/diagram-layout.ts`): size nodes to their labels, lay out a fresh design left to right with dagre (the model's coordinates often overlap), keep the user's layout when extending (a new node the model places on top of an existing one moves to the nearest clear spot), and attach each edge to the facing sides of its nodes.
5. On an **empty canvas**, in a single storage mutation, snapshot the flow, apply the plan and post the reply. On a canvas with **existing work**, store the plan as a pending **proposal** instead (`lib/ai-proposal.ts`): everyone sees it as ghost changes (added green, changed amber, removed red), and an editor applies or discards it. Apply saves a "Before AI" version on the server, then re-validates the plan against the canvas as it is now and applies it in one undoable mutation, using the same `lib/ai-plan.ts` code the agent uses.
6. On any failure, leave the canvas untouched and post an explanation instead.

Snapshots (last 5) live in room storage. "Undo last AI change" restores the newest one as an ordinary collaborative edit (`lib/canvas-snapshots.ts`).

`lib/gemini.ts` tries a list of models in order and moves to the next on rate limits, overload, 5xx responses and timeouts, including errors the AI SDK wraps after its own retries. Override the list with `GEMINI_MODELS`.

### Version history

`lib/canvas-versions.ts` saves versions to Postgres. The server always reads the canvas from the room itself (`getStorageDocument`); browsers never upload canvas data, so a version can't be forged.

- **Autosave:** while the canvas changes, each editor nudges `POST /versions/checkpoint` at most once a minute until a nudge settles its edits. When the tab is hidden or closed it sends a final checkpoint via `sendBeacon` (`?final=1`), which only needs a 1-minute gap, so a session's last edits are kept. The server returns early if an autosave is too recent, then reads the room outside any transaction (a slow Liveblocks call never holds a database connection), and finally, under a per-project advisory lock, re-checks recency, skips content matching the newest version's hash, and inserts. Concurrent nudges therefore save one version.
- **Named versions** from the History panel, and **before-AI versions** written by the design agent after it applies a change (best-effort; the room snapshot still backs "Undo last AI change").
- **Restore:** the route first saves the current canvas as a "before restore" version and only then returns the target. The browser applies it with one `useMutation` (`replaceFlow`), so it syncs to everyone and one Ctrl+Z undoes it. If the backup fails, nothing is restored.
- **Retention:** the newest 50 automatic versions (autosave, AI, before-restore) per project; named versions are kept (up to 200).

### Messages and undo

Liveblocks undo/redo is per client and covers that client's storage writes. Team chat is written inside `room.history.disable()`, and AI prompts and replies are written server-side, so Ctrl+Z on the canvas never removes a message. A template import is one batched write, so one undo reverts it.

## Environments

| | Database | Background tasks (Trigger.dev) | Deployed by |
|---|---|---|---|
| Production (`main`) | Production Postgres | Production environment | Vercel on push; migrations and `trigger.dev deploy` by hand, after review |
| Preview (any other branch) | Shared **staging** Postgres | Preview branch with the git branch's name | Vercel builds the app; `.github/workflows/preview.yml` migrates staging and deploys the tasks |
| Local | Staging Postgres | Development environment (`trigger.dev dev`) | `npm run dev` |

Previews and local development never touch production data. The Trigger.dev SDK routes a preview deployment's runs to the preview branch named by `VERCEL_GIT_COMMIT_REF`, so background jobs write to staging too. Liveblocks, Clerk (development instance) and Gemini are shared; rooms are keyed by project ID, and staging project IDs never collide with production ones.

All previews share one staging database rather than one database per branch. That keeps production on Prisma Postgres (which has no branching) and costs nothing; the trade-off is that two branches with conflicting migrations would need staging reset by hand.

### One-time setup

1. **Prisma Console:** create a second database (e.g. `archflow-staging`) and copy its connection string.
2. **Trigger.dev:** enable the Preview environment, copy its secret key (`tr_preview_…`), and set its environment variables: `DATABASE_URL` (staging), `LIVEBLOCKS_SECRET_KEY` and `GOOGLE_GENERATIVE_AI_API_KEY`. Create a personal access token for CI.
3. **GitHub** (Settings → Secrets and variables → Actions): secrets `STAGING_DATABASE_URL` and `TRIGGER_ACCESS_TOKEN`; variable `TRIGGER_PROJECT_REF`.
4. **Vercel** (archflow-ai → Settings → Environment Variables): limit the existing `DATABASE_URL` and `TRIGGER_SECRET_KEY` to Production, then add Preview-only values: the staging connection string and the `tr_preview_…` key.
5. **Local:** point `DATABASE_URL` in `.env.local` at staging and run `npx prisma migrate deploy`.

## Decisions

- **Functions in Singapore (`vercel.json` → `sin1`), next to the database.** The Postgres database is in Asia; with functions in Vercel's default US-East region every query crossed the Pacific, and a version-history request (about six queries) took 1–2 s. Co-locating them costs one slower Clerk lookup per request, which is the better trade.

- **Plan-then-apply instead of letting tools mutate directly.** Validating the whole plan first means a bad tool call can't leave the canvas half-edited, and the change lands as one atomic mutation.
- **Snapshots in room storage for undo, Postgres for history.** The last 5 pre-AI snapshots live in the room so "Undo last AI change" is instant for everyone and bounded (5 × canvas size). Long-lived history goes to Postgres, because everything in room storage is downloaded by every client on open.
- **Rate limiting in Postgres instead of Redis.** Every AI run already writes a `TaskRun` row, so the limit needs no new infrastructure; the advisory lock makes it atomic.
- **Access tokens instead of ID tokens for Liveblocks.** ID tokens rely on permissions stored on the room, which the app never revoked; access tokens carry the permission themselves.

## Testing

- **Unit and route tests (Vitest):** route handlers with their external clients (Clerk, Prisma, Trigger.dev, Liveblocks) mocked at the module boundary; the agent, layout, snapshot and message logic against real Liveblocks `LiveObject`/`LiveMap` structures. Run in CI with typecheck, lint and a production build on every push.
- **End-to-end tests (Playwright):** a real browser signed in as a Clerk test user, against the real services: project creation, template import and undo, chat surviving undo, and two browsers collaborating on one canvas. They need real credentials, so they run locally (`npm run test:e2e`) rather than in CI.

## Observability

Server errors are logged as one JSON object per line (`lib/logger.ts`) with an event name and context such as `projectId`, so Vercel and Trigger.dev log search can filter on them.
