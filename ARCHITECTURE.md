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
| The canvas, chat and AI conversation | Liveblocks room storage (CRDT) | Concurrent edits merge without conflicts; presence and cursors come for free |
| AI runs | Trigger.dev tasks, tracked in `TaskRun` | Generation takes 10–60 s, longer than a serverless request should live; runs are durable and observable |
| Generated specs | Vercel Blob, indexed by `ProjectSpec` | Large text files don't belong in Postgres rows |

A project's ID is also its Liveblocks room ID.

## Security model

Every route resolves the caller with Clerk, then checks project access in Postgres (`lib/project-access.ts`) before touching anything else.

- **Realtime access:** `/api/liveblocks-auth` checks access, then issues an access token scoped to that one room (`prepareSession` + `allow(room, FULL_ACCESS)`). Nothing is stored on the Liveblocks side, so removing a collaborator takes effect when their token expires.
- **AI routes** (`/api/ai/design`, `/api/ai/spec`) verify access to the room, validate input with zod, and reserve a rate-limit slot before starting a task.
- **Rate limiting** (`lib/rate-limit.ts`): 15 AI runs per user per 10 minutes. A transaction takes a per-user Postgres advisory lock, counts recent `TaskRun` rows and inserts a pending row, so parallel requests can't all slip through. The route confirms the row with the real run ID, or releases it if the task fails to start.
- **Spec input is built server-side** from room storage, capped in size, never taken from the client.
- **Public demo:** the project named by `DEMO_PROJECT_ID` is the one exception. Anyone who isn't a member gets a read-only token for that room alone, and `/demo` renders the canvas with every editing path disabled. Without the env var, every room is private.
- **IDs are generated server-side.** Deleting a project also deletes its room, blobs and run records.

## The AI design agent

`trigger/design-agent.ts` → `runDesignAgent(payload, deps)`:

1. Read the room's current canvas.
2. Ask Gemini for a plan expressed as **tool calls** (`addNode`, `addEdge`, `moveNode`, `deleteNode`, …). The tools have no `execute`; the model only plans.
3. Validate the plan against the graph (an edge must point at a node that exists or is being added).
4. In a single storage mutation, **snapshot the current flow**, then apply the plan. Collaborators see one atomic change.
5. On any failure, leave the canvas untouched and broadcast an error.

Snapshots (last 5) live in room storage. "Undo last AI change" restores the newest one as an ordinary collaborative edit (`lib/canvas-snapshots.ts`).

`lib/gemini.ts` tries a list of models in order and moves to the next on rate limits, 5xx responses and timeouts. Override the list with `GEMINI_MODELS`.

## Decisions

- **Plan-then-apply instead of letting tools mutate directly.** Validating the whole plan first means a bad tool call can't leave the canvas half-edited, and the change lands as one atomic mutation.
- **Snapshots in room storage instead of a database table.** Undo then works for everyone in the room instantly, needs no migration, and is bounded (5 × canvas size).
- **Rate limiting in Postgres instead of Redis.** Every AI run already writes a `TaskRun` row, so the limit needs no new infrastructure; the advisory lock makes it atomic.
- **Access tokens instead of ID tokens for Liveblocks.** ID tokens rely on permissions stored on the room, which the app never revoked; access tokens carry the permission themselves.

## Testing

`npm test` runs Vitest. Route handlers are tested with their external clients (Clerk, Prisma, Trigger.dev, Liveblocks) mocked at the module boundary. The agent and snapshot logic run against real Liveblocks `LiveObject`/`LiveMap` structures. CI (`.github/workflows/ci.yml`) runs typecheck, lint, tests and a production build on every push.
