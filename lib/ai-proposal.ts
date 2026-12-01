import { LiveMap, LiveObject, type JsonObject, type Lson } from "@liveblocks/client"
import type { LiveblocksEdge, LiveblocksNode } from "@liveblocks/react-flow"
import { applyPlan, validatePlan, type LiveMapLike, type PlanAction, type PlanToolName } from "@/lib/ai-plan"
import { EDGE_SYNC_CONFIG, NODE_SYNC_CONFIG, saveSnapshot } from "@/lib/canvas-snapshots"
import type { CanvasEdge, CanvasNode } from "@/types/canvas"

/**
 * An AI change waiting for an editor to apply or discard it (room storage `proposal`).
 * `actions` is the validated, laid-out plan as JSON, so the room holds plain data only.
 */
export type Proposal = {
  id: string
  createdAt: number
  prompt: string
  summary: string
  actions: string
}

const TOOLS = new Set<PlanToolName>(["addNode", "moveNode", "resizeNode", "updateNodeData", "deleteNode", "addEdge", "deleteEdge"])

/**
 * Reads a proposal's plan. The proposal lives in shared room storage that any editor's
 * client can write, so a malformed value must never throw (it would break the canvas and
 * AI panel for everyone). Returns null if it can't be read; unknown steps are dropped.
 */
export function parseProposalActions(raw: unknown): PlanAction[] | null {
  if (typeof raw !== "string") return null
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!Array.isArray(parsed)) return null
  return parsed.filter(
    (a): a is PlanAction =>
      Boolean(a) &&
      typeof a === "object" &&
      TOOLS.has((a as PlanAction).toolName) &&
      Boolean((a as PlanAction).input) &&
      typeof (a as PlanAction).input === "object"
  )
}

export type FlowJson = { nodes: Record<string, unknown>; edges: Record<string, unknown> }

export type PlanDiff = {
  addedNodes: CanvasNode[]
  changedNodes: CanvasNode[]
  removedNodeIds: string[]
  addedEdges: CanvasEdge[]
  removedEdgeIds: string[]
}

type StorageRoot = { get(key: string): unknown; set(key: string, value: unknown): void; delete(key: string): void }
type FlowObject = { get(key: string): unknown; toJSON(): unknown }

const comparable = (n: CanvasNode) => JSON.stringify([n.data, n.position, n.width, n.height])

/**
 * What a plan would do to the canvas, worked out by applying it to a detached copy
 * with the same code that applies it for real.
 */
export function planDiff(actions: PlanAction[], flow: FlowJson): PlanDiff {
  const nodes = new LiveMap<string, Lson>()
  const edges = new LiveMap<string, Lson>()
  for (const [id, n] of Object.entries(flow.nodes)) nodes.set(id, LiveObject.from(n as JsonObject, NODE_SYNC_CONFIG) as unknown as Lson)
  for (const [id, e] of Object.entries(flow.edges)) edges.set(id, LiveObject.from(e as JsonObject, EDGE_SYNC_CONFIG) as unknown as Lson)

  applyPlan(
    validatePlan(actions, new Set(nodes.keys())),
    nodes as unknown as LiveMapLike<LiveblocksNode<CanvasNode>>,
    edges as unknown as LiveMapLike<LiveblocksEdge<CanvasEdge>>
  )

  const json = <T,>(m: LiveMap<string, Lson>) =>
    new Map([...m.entries()].map(([id, v]) => [id, (v as unknown as { toJSON(): T }).toJSON()]))
  const afterNodes = json<CanvasNode>(nodes)
  const afterEdges = json<CanvasEdge>(edges)
  const before = flow.nodes as Record<string, CanvasNode>

  const removedNodeIds = Object.keys(before).filter((id) => !afterNodes.has(id))
  const removedNodes = new Set(removedNodeIds)
  return {
    addedNodes: [...afterNodes].filter(([id]) => !(id in before)).map(([, n]) => n),
    changedNodes: [...afterNodes]
      .filter(([id, n]) => id in before && comparable(n) !== comparable(before[id]))
      .map(([, n]) => n),
    removedNodeIds,
    addedEdges: [...afterEdges].filter(([id]) => !(id in flow.edges)).map(([, e]) => e),
    removedEdgeIds: Object.entries(flow.edges as Record<string, CanvasEdge>)
      .filter(([id, e]) => !afterEdges.has(id) || removedNodes.has(e.source) || removedNodes.has(e.target))
      .map(([id]) => id),
  }
}

/**
 * Applies the pending proposal in one storage change: re-checks it against the
 * canvas as it is now (it may have changed since), snapshots the canvas for
 * "Undo last AI change", applies it and clears the proposal. Returns false if
 * there is nothing to apply.
 */
export function applyProposal(root: StorageRoot): boolean {
  const proposal = root.get("proposal") as Proposal | undefined
  const flow = root.get("flow") as FlowObject | undefined
  if (!proposal || !flow) return false

  const nodes = flow.get("nodes") as LiveMapLike<LiveblocksNode<CanvasNode>> & { keys(): Iterable<string> }
  const edges = flow.get("edges") as LiveMapLike<LiveblocksEdge<CanvasEdge>>
  const parsed = parseProposalActions(proposal.actions)
  if (!parsed) return false
  const actions = validatePlan(parsed, new Set(nodes.keys()))

  saveSnapshot(root, flow)
  applyPlan(actions, nodes, edges)
  root.delete("proposal")
  return true
}

export function discardProposal(root: StorageRoot) {
  root.delete("proposal")
}
