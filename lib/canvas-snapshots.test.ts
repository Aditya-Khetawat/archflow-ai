import { describe, expect, it } from "vitest"
import { LiveMap, LiveObject, type Lson, type LsonObject } from "@liveblocks/client"
import { restoreLatestSnapshot, saveSnapshot } from "./canvas-snapshots"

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
