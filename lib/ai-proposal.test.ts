import { describe, expect, it } from "vitest"
import { LiveMap, LiveObject, type JsonObject, type Lson, type LsonObject } from "@liveblocks/client"
import { applyProposal, discardProposal, parseProposalActions, planDiff, type Proposal } from "./ai-proposal"
import type { PlanAction } from "./ai-plan"

function storedNode(id: string, label: string, x = 0) {
  return { id, type: "canvasNode", position: { x, y: 0 }, width: 160, height: 80, data: { label, shape: "rectangle", color: "#1F1F1F", textColor: "#EDEDED" } }
}
const storedEdge = (id: string, source: string, target: string) => ({ id, type: "canvasEdge", source, target, data: { label: "" } })

const FLOW = {
  nodes: { api: storedNode("api", "API"), db: storedNode("db", "DB", 300), old: storedNode("old", "Legacy", 600) },
  edges: { e1: storedEdge("e1", "api", "db"), e2: storedEdge("e2", "db", "old") },
}

const add = (id: string, label: string): PlanAction => ({
  toolName: "addNode",
  input: { id, label, shape: "cylinder", colorIndex: 7, x: 0, y: 200, width: 120, height: 100 },
})
const PLAN: PlanAction[] = [
  add("cache", "Redis"),
  { toolName: "addEdge", input: { id: "e3", source: "api", target: "cache", label: "reads" } },
  { toolName: "updateNodeData", input: { id: "api", label: "Gateway" } },
  { toolName: "deleteNode", input: { id: "old" } },
]

describe("planDiff", () => {
  const diff = planDiff(PLAN, FLOW)

  it("lists new nodes and edges as they will look", () => {
    expect(diff.addedNodes.map((n) => [n.id, n.data.label, n.data.shape])).toEqual([["cache", "Redis", "cylinder"]])
    expect(diff.addedEdges.map((e) => [e.id, e.source, e.target, e.data?.label])).toEqual([["e3", "api", "cache", "reads"]])
  })

  it("lists removed nodes and the edges that go with them", () => {
    expect(diff.removedNodeIds).toEqual(["old"])
    expect(diff.removedEdgeIds).toEqual(["e2"])
  })

  it("lists changed nodes with their proposed data", () => {
    expect(diff.changedNodes.map((n) => [n.id, n.data.label])).toEqual([["api", "Gateway"]])
  })

  it("reports nothing for an empty plan", () => {
    const none = planDiff([], FLOW)
    expect([none.addedNodes, none.addedEdges, none.removedNodeIds, none.removedEdgeIds, none.changedNodes]).toEqual([[], [], [], [], []])
  })
})

function makeRoot(withProposal = true) {
  const nodes = new LiveMap<string, Lson>()
  const edges = new LiveMap<string, Lson>()
  for (const [id, n] of Object.entries(FLOW.nodes)) nodes.set(id, LiveObject.from(n as unknown as JsonObject) as unknown as Lson)
  for (const [id, e] of Object.entries(FLOW.edges)) edges.set(id, LiveObject.from(e as unknown as JsonObject) as unknown as Lson)
  const root = new LiveObject<LsonObject>({ flow: new LiveObject({ nodes, edges }) })
  if (withProposal) {
    const proposal: Proposal = { id: "p1", createdAt: 1, prompt: "add a cache", summary: "Added Redis.", actions: JSON.stringify(PLAN) }
    root.set("proposal", proposal)
  }
  return root
}
const flowJson = (root: LiveObject<LsonObject>) =>
  (root.toJSON() as { flow: { nodes: Record<string, { data: { label: string } }>; edges: Record<string, unknown> } }).flow

describe("applyProposal", () => {
  it("applies the plan, snapshots the old canvas and clears the proposal", () => {
    const root = makeRoot()
    expect(applyProposal(root)).toBe(true)

    const flow = flowJson(root)
    expect(Object.keys(flow.nodes).sort()).toEqual(["api", "cache", "db"])
    expect(flow.nodes.api.data.label).toBe("Gateway")
    expect(Object.keys(flow.edges)).toContain("e3")
    expect(root.get("proposal")).toBeUndefined()
    expect((root.get("snapshots") as LiveMap<string, Lson>).size).toBe(1)
  })

  it("skips steps that no longer fit a canvas changed since the proposal", () => {
    const root = makeRoot()
    const flow = root.get("flow") as LiveObject<{ nodes: LiveMap<string, Lson> }>
    flow.get("nodes").delete("api") // someone deleted the API node meanwhile
    expect(applyProposal(root)).toBe(true)
    const after = flowJson(root)
    expect(Object.keys(after.nodes).sort()).toEqual(["cache", "db"])
    expect(after.edges).not.toHaveProperty("e3")
  })

  it("does nothing without a proposal", () => {
    const root = makeRoot(false)
    expect(applyProposal(root)).toBe(false)
    expect(root.get("snapshots")).toBeUndefined()
  })
})

describe("discardProposal", () => {
  it("removes the proposal and leaves the canvas alone", () => {
    const root = makeRoot()
    discardProposal(root)
    expect(root.get("proposal")).toBeUndefined()
    expect(Object.keys(flowJson(root).nodes).sort()).toEqual(["api", "db", "old"])
  })
})

describe("parseProposalActions", () => {
  it("reads a valid plan", () => {
    expect(parseProposalActions(JSON.stringify(PLAN))).toEqual(PLAN)
  })

  it.each([
    ["not json", "{oops"],
    ["not a list", JSON.stringify({ toolName: "addNode" })],
    ["missing", undefined],
    ["wrong type", 42],
  ])("returns null for a proposal that is %s, instead of throwing", (_name, raw) => {
    expect(parseProposalActions(raw)).toBeNull()
  })

  it("drops steps with unknown tools or no input", () => {
    const raw = JSON.stringify([...PLAN, { toolName: "dropDatabase", input: {} }, { toolName: "addNode" }, null])
    expect(parseProposalActions(raw)).toEqual(PLAN)
  })
})

describe("a malformed proposal in shared storage", () => {
  it("is not applied and doesn't throw", () => {
    const root = makeRoot(false)
    root.set("proposal", { id: "x", createdAt: 1, prompt: "p", summary: "s", actions: "{broken" })
    expect(() => applyProposal(root)).not.toThrow()
    expect(applyProposal(root)).toBe(false)
    expect(Object.keys(flowJson(root).nodes).sort()).toEqual(["api", "db", "old"])
  })
})
