import { describe, expect, it } from "vitest"
import { LiveMap, LiveObject, type Lson, type LsonObject } from "@liveblocks/client"
import { replaceFlow, restoreLatestSnapshot, saveSnapshot } from "./canvas-snapshots"

function node(id: string) {
  return new LiveObject({ id, type: "canvasNode", position: { x: 0, y: 0 }, data: new LiveObject({ label: id }) })
}

function makeRoot(ids: string[]) {
  const nodes = new LiveMap<string, ReturnType<typeof node>>()
  for (const id of ids) nodes.set(id, node(id))
  return new LiveObject<LsonObject>({
    flow: new LiveObject({ nodes, edges: new LiveMap() }),
  })
}

const ids = (root: LiveObject<LsonObject>) => {
  const flow = root.get("flow") as LiveObject<{ nodes: LiveMap<string, Lson> }>
  return [...flow.get("nodes").keys()].sort()
}

describe("restoreLatestSnapshot", () => {
  it("returns false when there is nothing to restore", () => {
    expect(restoreLatestSnapshot(makeRoot(["a"]))).toBe(false)
  })

  it("restores the most recent snapshot and consumes it", () => {
    const root = makeRoot(["a", "b"])
    const flow = root.get("flow") as LiveObject<{ nodes: LiveMap<string, Lson> }>
    saveSnapshot(root, flow) // snapshot of {a, b}
    flow.get("nodes").delete("b")
    flow.get("nodes").set("c", node("c"))

    expect(restoreLatestSnapshot(root)).toBe(true)

    expect(ids(root)).toEqual(["a", "b"])
    expect((root.get("snapshots") as LiveMap<string, Lson>).size).toBe(0)
  })

  it("restored nodes stay editable live objects", () => {
    const root = makeRoot(["a"])
    saveSnapshot(root, root.get("flow") as LiveObject<LsonObject>)
    restoreLatestSnapshot(root)
    const flow = root.get("flow") as LiveObject<{ nodes: LiveMap<string, LiveObject<{ data: LiveObject<{ label: string }> }>> }>
    const restored = flow.get("nodes").get("a")!
    restored.get("data").set("label", "renamed")
    expect(restored.get("data").get("label")).toBe("renamed")
  })
})

describe("replaceFlow", () => {
  it("replaces the canvas with a saved one, keeping every stored field", () => {
    const root = makeRoot(["a", "b"])
    const saved = {
      nodes: { z: { id: "z", type: "canvasNode", position: { x: 5, y: 6 }, data: { label: "Z" }, extra: 1 } },
      edges: { e1: { id: "e1", source: "z", target: "z" } },
    }

    expect(replaceFlow(root, saved)).toBe(true)

    expect(ids(root)).toEqual(["z"])
    const flow = root.get("flow") as LiveObject<{ nodes: LiveMap<string, Lson>; edges: LiveMap<string, Lson> }>
    expect([...flow.get("edges").keys()]).toEqual(["e1"])
    expect((flow.toJSON() as { nodes: Record<string, unknown> }).nodes.z).toEqual(saved.nodes.z)
  })

  it("returns false when the room has no canvas", () => {
    expect(replaceFlow(new LiveObject<LsonObject>({}), { nodes: {}, edges: {} })).toBe(false)
  })
})
