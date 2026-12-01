import { LiveMap, LiveObject } from "@liveblocks/client"
import type { JsonObject, Lson } from "@liveblocks/client"

/** How many pre-AI canvas snapshots a room keeps for "Undo AI change". */
export const MAX_SNAPSHOTS = 5

/** Sync configs matching @liveblocks/react-flow's storage layout for nodes and edges. */
export const NODE_SYNC_CONFIG = {
  selected: false,
  dragging: false,
  measured: false,
  resizing: false,
  position: "atomic",
  sourcePosition: "atomic",
  targetPosition: "atomic",
  extent: "atomic",
  origin: "atomic",
  handles: "atomic",
} as const

export const EDGE_SYNC_CONFIG = {
  selected: false,
  markerStart: "atomic",
  markerEnd: "atomic",
  label: "atomic",
  labelBgPadding: "atomic",
} as const

export type CanvasSnapshot = {
  createdAt: number
  /** JSON of the flow ({ nodes, edges }) before the AI changed it. */
  flow: string
}

type StorageNode = { get(key: string): unknown; set(key: string, value: unknown): void }
type MapLike = LiveMap<string, Lson>

/** Records the current flow so the next AI change can be undone. Keeps the newest MAX_SNAPSHOTS. */
export function saveSnapshot(root: StorageNode, flow: { toJSON(): unknown }) {
  let snapshots = root.get("snapshots") as LiveMap<string, CanvasSnapshot> | undefined
  if (!snapshots) {
    snapshots = new LiveMap<string, CanvasSnapshot>()
    root.set("snapshots", snapshots)
  }
  const createdAt = Date.now()
  snapshots.set(`${createdAt}-${Math.random().toString(36).slice(2, 8)}`, {
    createdAt,
    flow: JSON.stringify(flow.toJSON()),
  })
  const oldestFirst = [...snapshots.entries()].sort((a, b) => a[1].createdAt - b[1].createdAt)
  for (const [key] of oldestFirst.slice(0, Math.max(0, oldestFirst.length - MAX_SNAPSHOTS))) {
    snapshots.delete(key)
  }
}

export type SavedFlow = {
  nodes?: Record<string, JsonObject>
  edges?: Record<string, JsonObject>
}

/**
 * Replaces the room's canvas with a saved one (one storage batch when called from a
 * mutation, so one undo step). Returns false if the room has no canvas.
 */
export function replaceFlow(root: StorageNode, saved: SavedFlow): boolean {
  const flow = root.get("flow") as StorageNode | undefined
  if (!flow) return false
  const nodes = flow.get("nodes") as MapLike
  const edges = flow.get("edges") as MapLike
  for (const key of [...edges.keys()]) edges.delete(key)
  for (const key of [...nodes.keys()]) nodes.delete(key)
  for (const [id, n] of Object.entries(saved.nodes ?? {})) nodes.set(id, LiveObject.from(n, NODE_SYNC_CONFIG))
  for (const [id, e] of Object.entries(saved.edges ?? {})) edges.set(id, LiveObject.from(e, EDGE_SYNC_CONFIG))
  return true
}

/** Replaces the canvas with the newest snapshot and removes that snapshot. Returns false if none exist. */
export function restoreLatestSnapshot(root: StorageNode): boolean {
  const snapshots = root.get("snapshots") as LiveMap<string, CanvasSnapshot> | undefined
  if (!snapshots || snapshots.size === 0) return false

  const [latestKey, latest] = [...snapshots.entries()].sort((a, b) => b[1].createdAt - a[1].createdAt)[0]
  if (!replaceFlow(root, JSON.parse(latest.flow) as SavedFlow)) return false
  snapshots.delete(latestKey)
  return true
}
