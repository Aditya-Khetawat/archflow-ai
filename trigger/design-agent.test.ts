import { beforeEach, describe, expect, it, vi } from "vitest"
import { LiveMap, LiveObject, type Lson, type LsonObject } from "@liveblocks/client"
import { runDesignAgent, MAX_SNAPSHOTS, type DesignAgentDeps } from "./design-agent"
import { applyProposal, type Proposal } from "@/lib/ai-proposal"

vi.mock("@/lib/liveblocks", () => ({ getLiveblocks: () => ({}) }))

type AnyRoot = LiveObject<LsonObject>

function makeRoom(existingNodes: Record<string, { label: string }> = {}) {
  const nodes = new LiveMap<string, LiveObject<LsonObject>>()
  for (const [id, { label }] of Object.entries(existingNodes)) {
    nodes.set(
      id,
      new LiveObject({
        id,
        type: "canvasNode",
        position: { x: 0, y: 0 },
        data: new LiveObject({ label, shape: "rectangle" }),
      })
    )
  }
  const root: AnyRoot = new LiveObject({
    flow: new LiveObject({ nodes, edges: new LiveMap() }),
  })
  return root
}

function nodeIds(root: AnyRoot) {
  const flow = root.get("flow") as LiveObject<{ nodes: LiveMap<string, Lson> }>
  return [...flow.get("nodes").keys()].sort()
}

function architectMessages(root: AnyRoot) {
  const m = root.get("architect") as LiveMap<string, Lson> | undefined
  return m ? [...m.values()] : []
}

function makeDeps(root: AnyRoot, generate: DesignAgentDeps["generate"]): DesignAgentDeps {
  return {
    liveblocks: {
      getStorageDocument: vi.fn(async () => root.toJSON() as LsonObject),
      mutateStorage: vi.fn(async (_roomId, fn) => {
        await fn({ root })
      }),
      broadcastEvent: vi.fn(async () => {}),
      setPresence: vi.fn(async () => {}),
    },
    generate,
  }
}

const payload = { prompt: "design", roomId: "room-1", userId: "user_1" }

describe("runDesignAgent", () => {
  let root: AnyRoot
  beforeEach(() => {
    root = makeRoom({ "user-db": { label: "User DB" }, "api": { label: "API" } })
  })

  it("leaves the canvas untouched and rethrows when generation fails", async () => {
    const deps = makeDeps(root, async () => {
      throw new Error("429 quota exceeded")
    })

    await expect(runDesignAgent(payload, deps)).rejects.toThrow("429 quota exceeded")

    expect(nodeIds(root)).toEqual(["api", "user-db"])
    expect(root.get("snapshots")).toBeUndefined()
    expect(architectMessages(root)).toEqual([
      expect.objectContaining({ role: "assistant", senderId: "archflow-ai", content: expect.stringMatching(/not changed/) }),
    ])
    expect(deps.liveblocks.broadcastEvent).toHaveBeenCalledWith(
      "room-1",
      expect.objectContaining({ type: "ai-status", status: "error" })
    )
  })

  it("adds new nodes and skips edges that point at unknown nodes", async () => {
    const deps = makeDeps(root, async () => [
      { toolName: "addNode", input: { id: "cache", label: "Redis", shape: "cylinder", colorIndex: 7, x: 0, y: 0 } },
      { toolName: "addEdge", input: { id: "e1", source: "api", target: "cache" } },
      { toolName: "addEdge", input: { id: "e2", source: "api", target: "ghost" } },
      { toolName: "finalizeDesign", input: { summary: "Added a cache." } },
    ])

    const result = await runDesignAgent(payload, deps)
    applyProposal(root)

    expect(nodeIds(root)).toEqual(["api", "cache", "user-db"])
    const flow = root.get("flow") as LiveObject<{ edges: LiveMap<string, Lson> }>
    expect([...flow.get("edges").keys()]).toEqual(["e1"])
    expect(result.summary).toBe("Added a cache.")
  })

  describe("layout", () => {
    type StoredNode = { position: { x: number; y: number }; width: number; height: number }
    type StoredEdge = { sourceHandle: string | null; targetHandle: string | null }
    const flowJson = (r: AnyRoot) =>
      (r.toJSON() as { flow: { nodes: Record<string, StoredNode>; edges: Record<string, StoredEdge> } }).flow
    const addNode = (id: string, label: string, shape = "rectangle") => ({
      toolName: "addNode" as const,
      input: { id, label, shape, colorIndex: 1, x: 0, y: 0 },
    })
    const addEdge = (id: string, source: string, target: string) => ({
      toolName: "addEdge" as const,
      input: { id, source, target },
    })

    it("auto-lays out a fresh design so nodes don't overlap, even if the model stacks them", async () => {
      const empty = makeRoom()
      await runDesignAgent(
        payload,
        makeDeps(empty, async () => [
          addNode("client", "Client"),
          addNode("api", "API"),
          addNode("db", "Database", "cylinder"),
          addEdge("e1", "client", "api"),
          addEdge("e2", "api", "db"),
        ])
      )
      const nodes = Object.values(flowJson(empty).nodes)
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const [a, b] = [nodes[i], nodes[j]]
          const overlap =
            a.position.x < b.position.x + b.width && b.position.x < a.position.x + a.width &&
            a.position.y < b.position.y + b.height && b.position.y < a.position.y + a.height
          expect(overlap).toBe(false)
        }
      }
    })

    it("connects every new edge on facing sides instead of a default handle", async () => {
      const empty = makeRoom()
      await runDesignAgent(
        payload,
        makeDeps(empty, async () => [addNode("a", "A"), addNode("b", "B"), addEdge("e1", "a", "b")])
      )
      expect(flowJson(empty).edges.e1).toEqual(expect.objectContaining({ sourceHandle: "right", targetHandle: "left" }))
    })

    it("keeps the user's layout when extending an existing canvas", async () => {
      await runDesignAgent(
        payload,
        makeDeps(root, async () => [{ toolName: "addNode", input: { id: "cache", label: "Cache", shape: "cylinder", colorIndex: 7, x: 500, y: 40 } }])
      )
      applyProposal(root)
      const nodes = flowJson(root).nodes
      expect(nodes.api.position).toEqual({ x: 0, y: 0 })
      expect(nodes.cache.position).toEqual({ x: 500, y: 40 })
    })

    it("moves a new block off existing ones when the model places it on top of them", async () => {
      await runDesignAgent(
        payload,
        makeDeps(root, async () => [{ toolName: "addNode", input: { id: "cache", label: "Cache", shape: "cylinder", colorIndex: 7, x: 40, y: 20 } }])
      )
      applyProposal(root)
      const { cache, api } = flowJson(root).nodes
      const apiBox = { x: api.position.x, y: api.position.y, width: api.width ?? 160, height: api.height ?? 80 }
      const overlap =
        cache.position.x < apiBox.x + apiBox.width && apiBox.x < cache.position.x + cache.width &&
        cache.position.y < apiBox.y + apiBox.height && apiBox.y < cache.position.y + cache.height
      expect(overlap).toBe(false)
    })

    it("widens nodes whose labels would otherwise be cut off", async () => {
      const empty = makeRoom()
      await runDesignAgent(payload, makeDeps(empty, async () => [addNode("w", "Payment Reconciliation Worker")]))
      expect(flowJson(empty).nodes.w.width).toBeGreaterThan(160)
    })
  })

  it("describes the canvas to the model compactly instead of dumping raw JSON", async () => {
    let prompt = ""
    await runDesignAgent(
      payload,
      makeDeps(root, async (args) => {
        prompt = args.prompt
        return [{ toolName: "finalizeDesign", input: { summary: "ok" } }]
      })
    )
    expect(prompt).toContain("api: API (rectangle) at 0,0")
    expect(prompt).not.toContain('"position"')
  })

  it("fails clearly instead of silently skipping when the room has no canvas", async () => {
    const bare = new LiveObject<LsonObject>({})
    await expect(
      runDesignAgent(payload, makeDeps(bare, async () => [
        { toolName: "addNode", input: { id: "a", label: "A", shape: "rectangle", colorIndex: 1, x: 0, y: 0 } },
        { toolName: "finalizeDesign", input: { summary: "Done." } },
      ]))
    ).rejects.toThrow(/canvas/i)
  })

  describe("incomplete plans", () => {
    const addNode = (id: string) => ({
      toolName: "addNode" as const,
      input: { id, label: id, shape: "rectangle", colorIndex: 1, x: 0, y: 0 },
    })
    const finalize = { toolName: "finalizeDesign" as const, input: { summary: "Done." } }

    it("asks again when the model stops before finalizing, and applies the finished plan", async () => {
      const empty = makeRoom()
      const generate = vi
        .fn<DesignAgentDeps["generate"]>()
        .mockResolvedValueOnce([addNode("only-one")])
        .mockResolvedValueOnce([addNode("a"), addNode("b"), addNode("c"), finalize])

      const result = await runDesignAgent(payload, makeDeps(empty, generate))

      expect(generate).toHaveBeenCalledTimes(2)
      expect(nodeIds(empty)).toEqual(["a", "b", "c"])
      expect(result.summary).toBe("Done.")
    })

    it("applies the most complete attempt and says so when the model never finishes", async () => {
      const empty = makeRoom()
      const generate = vi
        .fn<DesignAgentDeps["generate"]>()
        .mockResolvedValueOnce([addNode("a")])
        .mockResolvedValueOnce([addNode("a"), addNode("b")])

      await runDesignAgent(payload, makeDeps(empty, generate))

      expect(nodeIds(empty)).toEqual(["a", "b"])
      expect(architectMessages(empty)).toEqual([
        expect.objectContaining({ role: "assistant", content: expect.stringMatching(/may be incomplete/i) }),
      ])
    })

    it("does not retry a finished plan", async () => {
      const generate = vi.fn<DesignAgentDeps["generate"]>().mockResolvedValue([addNode("a"), finalize])
      await runDesignAgent(payload, makeDeps(makeRoom(), generate))
      expect(generate).toHaveBeenCalledTimes(1)
    })
  })

  // Liveblocks' presence TTL is in seconds (2 to 3599). Milliseconds here once left the
  // AI's avatar in rooms for 50 minutes after every run.
  it("shows the AI as present while it works and lets that lapse within seconds of finishing", async () => {
    const deps = makeDeps(root, async () => [
      { toolName: "addNode", input: { id: "cache", label: "Cache", shape: "cylinder", colorIndex: 7, x: 500, y: 40 } },
      { toolName: "finalizeDesign", input: { summary: "Added a cache." } },
    ])
    await runDesignAgent(payload, deps)
    const calls = (deps.liveblocks.setPresence as ReturnType<typeof vi.fn>).mock.calls.map(([, opts]) => opts)
    const start = calls.find((o) => o.data.thinking === true)
    const end = calls.find((o) => o.data.thinking === false)
    for (const o of [start, end]) expect(o.ttl).toBeGreaterThanOrEqual(2)
    expect(start.ttl).toBeLessThanOrEqual(300)
    expect(end.ttl).toBeLessThanOrEqual(5)
  })

  it("posts its summary to the AI conversation as the assistant", async () => {
    const deps = makeDeps(root, async () => [
      { toolName: "addNode", input: { id: "cache", label: "Redis", shape: "cylinder", colorIndex: 7, x: 0, y: 0 } },
      { toolName: "finalizeDesign", input: { summary: "Added a cache." } },
    ])
    await runDesignAgent(payload, deps)
    expect(architectMessages(root)).toEqual([
      expect.objectContaining({
        role: "assistant",
        sender: "ArchFlow AI",
        senderId: "archflow-ai",
        content: expect.stringMatching(/^Added a cache\.[\s\S]*Apply or Discard/),
      }),
    ])
  })

  describe("proposals", () => {
    const deleteUserDb = async () => [
      { toolName: "deleteNode" as const, input: { id: "user-db" } },
      { toolName: "finalizeDesign" as const, input: { summary: "Removed the user DB." } },
    ]
    const proposal = (r: AnyRoot) => r.get("proposal") as Proposal | undefined

    it("proposes changes to an existing canvas instead of applying them", async () => {
      await runDesignAgent({ ...payload, prompt: "drop the user db" }, makeDeps(root, deleteUserDb))

      expect(nodeIds(root)).toEqual(["api", "user-db"])
      expect(root.get("snapshots")).toBeUndefined()
      const p = proposal(root)!
      expect(p).toEqual(expect.objectContaining({ prompt: "drop the user db", summary: "Removed the user DB." }))
      expect(JSON.parse(p.actions)).toEqual([{ toolName: "deleteNode", input: { id: "user-db" } }])
    })

    it("applies a design to an empty canvas straight away", async () => {
      const empty = makeRoom()
      await runDesignAgent(payload, makeDeps(empty, async () => [
        { toolName: "addNode", input: { id: "a", label: "A", shape: "rectangle", colorIndex: 1, x: 0, y: 0 } },
      ]))
      expect(nodeIds(empty)).toEqual(["a"])
      expect(proposal(empty)).toBeUndefined()
    })

    it("replaces an older pending proposal", async () => {
      await runDesignAgent(payload, makeDeps(root, deleteUserDb))
      const first = proposal(root)!.id
      await runDesignAgent(payload, makeDeps(root, deleteUserDb))
      expect(proposal(root)!.id).not.toBe(first)
    })

    it("proposes nothing when the plan changes nothing", async () => {
      await runDesignAgent(payload, makeDeps(root, async () => [{ toolName: "finalizeDesign", input: { summary: "Looks good." } }]))
      expect(proposal(root)).toBeUndefined()
    })
  })

  it("saves a snapshot of the previous canvas before applying changes", async () => {
    const deps = makeDeps(root, async () => [{ toolName: "deleteNode", input: { id: "user-db" } }])

    await runDesignAgent(payload, deps)
    applyProposal(root)

    expect(nodeIds(root)).toEqual(["api"])
    const snapshots = root.get("snapshots") as LiveMap<string, { flow: string; createdAt: number }>
    expect(snapshots.size).toBe(1)
    const saved = JSON.parse([...snapshots.values()][0].flow)
    expect(Object.keys(saved.nodes).sort()).toEqual(["api", "user-db"])
  })

  it(`keeps at most ${MAX_SNAPSHOTS} snapshots`, async () => {
    const deps = makeDeps(root, async () => [
      { toolName: "updateNodeData", input: { id: "api", label: "Gateway" } },
    ])

    for (let i = 0; i < MAX_SNAPSHOTS + 2; i++) {
      await runDesignAgent(payload, deps)
      applyProposal(root)
    }

    const snapshots = root.get("snapshots") as LiveMap<string, Lson>
    expect(snapshots.size).toBe(MAX_SNAPSHOTS)
  })
})
