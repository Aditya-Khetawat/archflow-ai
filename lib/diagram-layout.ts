import dagre from "@dagrejs/dagre"
import { SHAPE_DEFAULTS, type NodeShape } from "@/types/canvas"

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

export type Side = "top" | "bottom" | "left" | "right"

const CLEAR_STEP = 20
const CLEAR_MAX_RINGS = 80

function collides(b: Box, taken: Box[], gap: number) {
  return taken.some(
    (t) => b.x < t.x + t.width + gap && t.x < b.x + b.width + gap && b.y < t.y + t.height + gap && t.y < b.y + b.height + gap
  )
}

/**
 * The nearest position to `box` where it covers none of `taken` (keeping `gap`
 * around each). Searches outward in rings on a 20px grid; ties go to the first
 * candidate found, so the result is deterministic.
 */
export function clearSpot(box: Box, taken: Box[], gap = 32): { x: number; y: number } {
  if (!collides(box, taken, gap)) return { x: box.x, y: box.y }
  let best: { x: number; y: number; d: number } | null = null
  for (let r = 1; r <= CLEAR_MAX_RINGS; r++) {
    if (best && r * CLEAR_STEP > best.d) break
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue
        const x = box.x + dx * CLEAR_STEP
        const y = box.y + dy * CLEAR_STEP
        const d = Math.hypot(x - box.x, y - box.y)
        if ((!best || d < best.d) && !collides({ ...box, x, y }, taken, gap)) best = { x, y, d }
      }
    }
  }
  return best ? { x: best.x, y: best.y } : { x: box.x, y: box.y }
}

const MAX_WIDTH = 280
const CHAR_WIDTH = 7.5 // ~13px Geist
const LABEL_PADDING = 48

/**
 * Diamonds and hexagons narrow toward their points, so the label needs more of the
 * box than on a rectangle.
 */
const SLOPED_ROOM: Partial<Record<NodeShape, number>> = { diamond: 1.35, hexagon: 1.15 }

/** Shape default, grown so long labels fit. Circles stay round. */
export function nodeSize(shape: NodeShape, label: string) {
  const base = SHAPE_DEFAULTS[shape] ?? SHAPE_DEFAULTS.rectangle
  const needed = Math.ceil((label.length * CHAR_WIDTH + LABEL_PADDING) * (SLOPED_ROOM[shape] ?? 1))
  if (needed <= base.width) return base
  if (shape === "circle") {
    const diameter = Math.min(MAX_WIDTH, needed)
    return { width: diameter, height: diameter }
  }
  return { width: Math.min(MAX_WIDTH, needed), height: base.height }
}

/** Chooses the facing sides of two nodes so edges route directly instead of piling onto one handle. */
export function pickHandles(source: Box, target: Box): { sourceHandle: Side; targetHandle: Side } {
  const dx = target.x + target.width / 2 - (source.x + source.width / 2)
  const dy = target.y + target.height / 2 - (source.y + source.height / 2)
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? { sourceHandle: "right", targetHandle: "left" } : { sourceHandle: "left", targetHandle: "right" }
  }
  return dy >= 0 ? { sourceHandle: "bottom", targetHandle: "top" } : { sourceHandle: "top", targetHandle: "bottom" }
}

export type LayoutDirection = "LR" | "RL" | "TB" | "BT"

/** Layered layout (dagre), left to right by default. Returns top-left positions keyed by node id. */
export function layoutGraph(
  nodes: { id: string; width: number; height: number }[],
  edges: { source: string; target: string }[],
  direction: LayoutDirection = "LR"
): Map<string, { x: number; y: number }> {
  const g = new dagre.graphlib.Graph()
  g.setGraph({ rankdir: direction, nodesep: 70, ranksep: 110, marginx: 40, marginy: 40 })
  g.setDefaultEdgeLabel(() => ({}))
  for (const n of nodes) g.setNode(n.id, { width: n.width, height: n.height })
  for (const e of edges) if (g.hasNode(e.source) && g.hasNode(e.target)) g.setEdge(e.source, e.target)
  dagre.layout(g)

  const positions = new Map<string, { x: number; y: number }>()
  for (const n of nodes) {
    const laid = g.node(n.id)
    // dagre returns centres; React Flow positions are top-left corners.
    positions.set(n.id, { x: Math.round(laid.x - n.width / 2), y: Math.round(laid.y - n.height / 2) })
  }
  return positions
}
