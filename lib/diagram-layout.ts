import dagre from "@dagrejs/dagre"
import { SHAPE_DEFAULTS, type NodeShape } from "@/types/canvas"

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

export type Side = "top" | "bottom" | "left" | "right"

const MAX_WIDTH = 280
const CHAR_WIDTH = 7.5 // ~13px Geist
const LABEL_PADDING = 48

/** Shape default, widened for long labels on shapes that can stretch horizontally. */
export function nodeSize(shape: NodeShape, label: string) {
  const base = SHAPE_DEFAULTS[shape] ?? SHAPE_DEFAULTS.rectangle
  if (shape !== "rectangle" && shape !== "pill" && shape !== "cylinder") return base
  const needed = Math.ceil(label.length * CHAR_WIDTH + LABEL_PADDING)
  return { width: Math.min(MAX_WIDTH, Math.max(base.width, needed)), height: base.height }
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
