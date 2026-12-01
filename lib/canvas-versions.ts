import { createHash } from "node:crypto"
import type { Prisma } from "@/app/generated/prisma/client"
import { getLiveblocks } from "@/lib/liveblocks"
import { prisma } from "@/lib/prisma"

/** The canvas as stored in the room: React Flow nodes and edges keyed by id. */
export type Flow = { nodes: Record<string, unknown>; edges: Record<string, unknown> }
export type VersionKind = "MANUAL" | "AUTO" | "AI" | "RESTORE"
export type VersionAuthor = { id: string | null; name: string | null }
export type VersionSummary = {
  id: string
  kind: VersionKind
  label: string | null
  createdByName: string | null
  nodeCount: number
  edgeCount: number
  createdAt: Date
}

/** At most one autosave per project in this window. */
export const AUTOSAVE_INTERVAL_MS = 10 * 60 * 1000
/** Autosave, AI and before-restore versions kept per project; named versions are never pruned. */
export const MAX_AUTOMATIC_VERSIONS = 50
export const MAX_MANUAL_VERSIONS = 200
export const MAX_VERSION_BYTES = 2 * 1024 * 1024

export class VersionError extends Error {
  constructor(public status: 409 | 413, message: string) {
    super(message)
    this.name = "VersionError"
  }
}

const SUMMARY_SELECT = {
  id: true,
  kind: true,
  label: true,
  createdByName: true,
  nodeCount: true,
  edgeCount: true,
  createdAt: true,
} as const

type Db = Pick<typeof prisma, "canvasVersion">

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical)
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value as Record<string, unknown>)
        .sort()
        .map((k) => [k, canonical((value as Record<string, unknown>)[k])])
    )
  }
  return value
}

/** Content hash that doesn't depend on key order. */
export function hashFlow(flow: Flow): string {
  return createHash("sha256").update(JSON.stringify(canonical(flow))).digest("hex")
}

const isRecord = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v)

/** Reads the project's current canvas from its Liveblocks room (room id == project id). */
export async function readRoomFlow(projectId: string): Promise<Flow> {
  const doc = (await getLiveblocks().getStorageDocument(projectId, "json")) as { flow?: unknown }
  const flow = isRecord(doc?.flow) ? doc.flow : {}
  return {
    nodes: isRecord(flow.nodes) ? flow.nodes : {},
    edges: isRecord(flow.edges) ? flow.edges : {},
  }
}

const tooLarge = (flow: Flow) => Buffer.byteLength(JSON.stringify(flow)) > MAX_VERSION_BYTES

type NewVersion = {
  projectId: string
  kind: VersionKind
  label?: string | null
  author: VersionAuthor
  flow: Flow
  /** A version pruning must keep (the one being restored). */
  keepId?: string
}

const lockProject = (tx: Pick<typeof prisma, "$executeRaw">, projectId: string) =>
  tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`versions:${projectId}`}))`

async function insertVersion(db: Db, args: NewVersion & { contentHash?: string }): Promise<VersionSummary> {
  const version = await db.canvasVersion.create({
    data: {
      projectId: args.projectId,
      kind: args.kind,
      label: args.label ?? null,
      createdById: args.author.id,
      createdByName: args.author.name,
      nodeCount: Object.keys(args.flow.nodes).length,
      edgeCount: Object.keys(args.flow.edges).length,
      contentHash: args.contentHash ?? hashFlow(args.flow),
      data: args.flow as Prisma.InputJsonValue,
    },
    select: SUMMARY_SELECT,
  })
  if (args.kind !== "MANUAL") await pruneVersions(db, args.projectId, args.keepId)
  return pick(version)
}

// The select already limits fields; pick() keeps the summary shape exact even when mocked.
function pick(v: VersionSummary): VersionSummary {
  const { id, kind, label, createdByName, nodeCount, edgeCount, createdAt } = v
  return { id, kind, label, createdByName, nodeCount, edgeCount, createdAt }
}

async function pruneVersions(db: Db, projectId: string, keepId?: string) {
  const overflow = await db.canvasVersion.findMany({
    where: { projectId, kind: { not: "MANUAL" } },
    orderBy: { createdAt: "desc" },
    skip: MAX_AUTOMATIC_VERSIONS,
    select: { id: true },
  })
  const ids = overflow.map((v) => v.id).filter((id) => id !== keepId)
  if (ids.length === 0) return
  await db.canvasVersion.deleteMany({
    where: { id: { in: ids }, kind: { not: "MANUAL" } },
  })
}

/** Saves a version of the given canvas. Throws VersionError (413 too large, 409 too many named versions). */
export async function createVersion(args: NewVersion): Promise<VersionSummary> {
  if (tooLarge(args.flow)) throw new VersionError(413, "This canvas is too large to save as a version.")
  if (args.kind !== "MANUAL") return insertVersion(prisma, args)

  // Count and insert under the project lock so parallel saves can't pass the cap together.
  return prisma.$transaction(async (tx) => {
    await lockProject(tx, args.projectId)
    const named = await tx.canvasVersion.count({ where: { projectId: args.projectId, kind: "MANUAL" } })
    if (named >= MAX_MANUAL_VERSIONS) {
      throw new VersionError(409, `This project already has ${MAX_MANUAL_VERSIONS} saved versions.`)
    }
    return insertVersion(tx, args)
  })
}

export type CheckpointResult = { saved: boolean; reason?: "recent" | "empty" | "unchanged" | "too_large" }

/** Minimum gap between autosaves for a final checkpoint (an editor leaving the page). */
export const FINAL_CHECKPOINT_FLOOR_MS = 60 * 1000

/**
 * Saves an autosave of the room's canvas if the last one is old enough and the canvas
 * changed. Normally one autosave per AUTOSAVE_INTERVAL_MS; a final checkpoint (sent when
 * an editor leaves) only needs FINAL_CHECKPOINT_FLOOR_MS, so a session's last edits land.
 *
 * The room is read outside any transaction, so a slow Liveblocks call never holds a
 * database connection or the lock. The insert runs under a per-project advisory lock
 * and re-checks for a recent autosave, so concurrent nudges save at most one version.
 */
export async function maybeCheckpoint(projectId: string, opts: { final?: boolean } = {}): Promise<CheckpointResult> {
  const window = opts.final ? FINAL_CHECKPOINT_FLOOR_MS : AUTOSAVE_INTERVAL_MS
  const recentAuto = (db: Db) =>
    db.canvasVersion.findFirst({
      where: { projectId, kind: "AUTO", createdAt: { gte: new Date(Date.now() - window) } },
      select: { id: true },
    })

  // Cheap pre-check: most nudges stop here without touching Liveblocks.
  if (await recentAuto(prisma)) return { saved: false, reason: "recent" }

  const flow = await readRoomFlow(projectId)
  if (Object.keys(flow.nodes).length === 0 && Object.keys(flow.edges).length === 0) {
    return { saved: false, reason: "empty" }
  }
  if (tooLarge(flow)) return { saved: false, reason: "too_large" }
  const contentHash = hashFlow(flow)

  return prisma.$transaction(async (tx) => {
    await lockProject(tx, projectId)
    if (await recentAuto(tx)) return { saved: false, reason: "recent" as const }

    const latest = await tx.canvasVersion.findFirst({
      where: { projectId },
      orderBy: { createdAt: "desc" },
      select: { contentHash: true },
    })
    if (latest?.contentHash === contentHash) return { saved: false, reason: "unchanged" as const }

    await insertVersion(tx, { projectId, kind: "AUTO", author: { id: null, name: null }, flow, contentHash })
    return { saved: true }
  })
}

/** Newest first, without canvas data. Retention bounds the count, so this returns all of them. */
export async function listVersions(projectId: string): Promise<VersionSummary[]> {
  return prisma.canvasVersion.findMany({
    where: { projectId },
    orderBy: { createdAt: "desc" },
    take: MAX_MANUAL_VERSIONS + MAX_AUTOMATIC_VERSIONS,
    select: SUMMARY_SELECT,
  })
}

/** A version with its canvas, only if it belongs to the project. */
export async function getVersion(
  projectId: string,
  versionId: string
): Promise<(VersionSummary & { data: Flow }) | null> {
  const v = await prisma.canvasVersion.findFirst({
    where: { id: versionId, projectId },
    select: { ...SUMMARY_SELECT, data: true },
  })
  return v ? { ...v, data: v.data as unknown as Flow } : null
}
