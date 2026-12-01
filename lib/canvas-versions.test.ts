import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => {
  const canvasVersion = {
    findFirst: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    count: vi.fn(),
    deleteMany: vi.fn(),
  }
  const executeRaw = vi.fn()
  const client = { canvasVersion, $executeRaw: executeRaw }
  return {
    canvasVersion,
    executeRaw,
    client,
    getStorageDocument: vi.fn(),
  }
})

vi.mock("@/lib/prisma", () => ({
  prisma: {
    ...mocks.client,
    $transaction: async (fn: (tx: unknown) => unknown) => fn(mocks.client),
  },
}))
vi.mock("@/lib/liveblocks", () => ({
  getLiveblocks: () => ({ getStorageDocument: mocks.getStorageDocument }),
}))

import {
  createVersion,
  hashFlow,
  listVersions,
  MAX_AUTOMATIC_VERSIONS,
  MAX_MANUAL_VERSIONS,
  maybeCheckpoint,
  readRoomFlow,
  VersionError,
  type Flow,
} from "./canvas-versions"

const flowWith = (...ids: string[]): Flow => ({
  nodes: Object.fromEntries(ids.map((id) => [id, { id, position: { x: 0, y: 0 } }])),
  edges: {},
})

const ROOM_FLOW = flowWith("a", "b")

beforeEach(() => {
  vi.clearAllMocks()
  mocks.getStorageDocument.mockResolvedValue({ flow: ROOM_FLOW, chat: {} })
  mocks.canvasVersion.findFirst.mockResolvedValue(null)
  mocks.canvasVersion.findMany.mockResolvedValue([])
  mocks.canvasVersion.count.mockResolvedValue(0)
  mocks.canvasVersion.create.mockImplementation(async ({ data }) => ({ id: "v1", createdAt: new Date(), ...data }))
  mocks.canvasVersion.deleteMany.mockResolvedValue({ count: 0 })
})

describe("hashFlow", () => {
  it("ignores key order", () => {
    const a = { nodes: { a: { x: 1, y: 2 } }, edges: {} }
    const b = { edges: {}, nodes: { a: { y: 2, x: 1 } } }
    expect(hashFlow(a)).toBe(hashFlow(b))
  })

  it("changes when content changes", () => {
    expect(hashFlow({ nodes: { a: { x: 1 } }, edges: {} })).not.toBe(hashFlow({ nodes: { a: { x: 2 } }, edges: {} }))
  })
})

describe("readRoomFlow", () => {
  it("returns an empty canvas for a room that has no flow yet", async () => {
    mocks.getStorageDocument.mockResolvedValue({})
    expect(await readRoomFlow("p1")).toEqual({ nodes: {}, edges: {} })
  })

  it("returns the room's nodes and edges", async () => {
    expect(await readRoomFlow("p1")).toEqual(ROOM_FLOW)
    expect(mocks.getStorageDocument).toHaveBeenCalledWith("p1", "json")
  })
})

describe("maybeCheckpoint", () => {
  const recentAuto = { id: "auto", kind: "AUTO", createdAt: new Date(Date.now() - 5 * 60_000), contentHash: "x" }

  it("skips without reading the room when an autosave is less than 10 minutes old", async () => {
    mocks.canvasVersion.findFirst.mockImplementation(async ({ where }) => (where.kind === "AUTO" ? recentAuto : null))
    expect(await maybeCheckpoint("p1")).toEqual({ saved: false, reason: "recent" })
    expect(mocks.getStorageDocument).not.toHaveBeenCalled()
    expect(mocks.canvasVersion.create).not.toHaveBeenCalled()
  })

  it("skips an empty canvas", async () => {
    mocks.getStorageDocument.mockResolvedValue({ flow: { nodes: {}, edges: {} } })
    expect(await maybeCheckpoint("p1")).toEqual({ saved: false, reason: "empty" })
    expect(mocks.canvasVersion.create).not.toHaveBeenCalled()
  })

  it("skips when the canvas matches the newest version of any kind", async () => {
    mocks.canvasVersion.findFirst.mockImplementation(async ({ where }) =>
      where.kind === "AUTO" ? null : { id: "m", kind: "MANUAL", contentHash: hashFlow(ROOM_FLOW) }
    )
    expect(await maybeCheckpoint("p1")).toEqual({ saved: false, reason: "unchanged" })
    expect(mocks.canvasVersion.create).not.toHaveBeenCalled()
  })

  it("saves an anonymous autosave when the canvas changed", async () => {
    expect(await maybeCheckpoint("p1")).toEqual({ saved: true })
    expect(mocks.canvasVersion.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          projectId: "p1",
          kind: "AUTO",
          createdById: null,
          createdByName: null,
          nodeCount: 2,
          edgeCount: 0,
          contentHash: hashFlow(ROOM_FLOW),
          data: ROOM_FLOW,
        }),
      })
    )
  })

  it("reads the room before taking the lock, so the lock is never held across network I/O", async () => {
    await maybeCheckpoint("p1")
    expect(mocks.executeRaw).toHaveBeenCalledTimes(1)
    expect(mocks.getStorageDocument.mock.invocationCallOrder[0]).toBeLessThan(mocks.executeRaw.mock.invocationCallOrder[0])
  })

  it("re-checks for a recent autosave under the lock, so concurrent nudges save one version", async () => {
    // First check (before the room read) sees nothing; the re-check under the lock sees
    // the autosave a concurrent nudge just committed.
    mocks.canvasVersion.findFirst
      .mockImplementationOnce(async () => null)
      .mockImplementation(async ({ where }) => (where.kind === "AUTO" ? recentAuto : null))
    expect(await maybeCheckpoint("p1")).toEqual({ saved: false, reason: "recent" })
    expect(mocks.canvasVersion.create).not.toHaveBeenCalled()
    const lockAt = mocks.executeRaw.mock.invocationCallOrder[0]
    expect(mocks.canvasVersion.findFirst.mock.invocationCallOrder.some((n) => n > lockAt)).toBe(true)
  })

  describe("final checkpoint when an editor leaves", () => {
    const autoAgo = (ms: number) => ({ id: "auto", kind: "AUTO", createdAt: new Date(Date.now() - ms), contentHash: "x" })

    it("saves the last edits even when an autosave is a few minutes old", async () => {
      mocks.canvasVersion.findFirst.mockImplementation(async ({ where }) => {
        if (where.kind !== "AUTO") return null
        const since = where.createdAt.gte.getTime()
        const auto = autoAgo(4 * 60_000)
        return auto.createdAt.getTime() >= since ? auto : null
      })
      expect(await maybeCheckpoint("p1", { final: true })).toEqual({ saved: true })
    })

    it("still allows at most one autosave a minute", async () => {
      mocks.canvasVersion.findFirst.mockImplementation(async ({ where }) => (where.kind === "AUTO" ? autoAgo(20_000) : null))
      expect(await maybeCheckpoint("p1", { final: true })).toEqual({ saved: false, reason: "recent" })
      expect(mocks.getStorageDocument).not.toHaveBeenCalled()
    })

    it("still skips an unchanged canvas", async () => {
      mocks.canvasVersion.findFirst.mockImplementation(async ({ where }) =>
        where.kind === "AUTO" ? null : { id: "m", kind: "MANUAL", contentHash: hashFlow(ROOM_FLOW) }
      )
      expect(await maybeCheckpoint("p1", { final: true })).toEqual({ saved: false, reason: "unchanged" })
    })
  })

  it("skips a canvas larger than 2 MB", async () => {
    const big = { nodes: { a: { blob: "x".repeat(2 * 1024 * 1024) } }, edges: {} }
    mocks.getStorageDocument.mockResolvedValue({ flow: big })
    expect(await maybeCheckpoint("p1")).toEqual({ saved: false, reason: "too_large" })
    expect(mocks.canvasVersion.create).not.toHaveBeenCalled()
  })
})

describe("createVersion", () => {
  const author = { id: "user_1", name: "Ada" }

  it("stores the author, counts and hash and returns a summary without the data", async () => {
    const v = await createVersion({ projectId: "p1", kind: "MANUAL", label: "v1", author, flow: ROOM_FLOW })
    expect(mocks.canvasVersion.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ label: "v1", createdById: "user_1", createdByName: "Ada", nodeCount: 2 }),
      })
    )
    expect(v).toEqual(expect.objectContaining({ id: "v1", kind: "MANUAL", label: "v1" }))
    expect(v).not.toHaveProperty("data")
    expect(v).not.toHaveProperty("contentHash")
  })

  it("rejects a canvas larger than 2 MB with 413", async () => {
    const big = { nodes: { a: { blob: "x".repeat(2 * 1024 * 1024) } }, edges: {} }
    const err = await createVersion({ projectId: "p1", kind: "MANUAL", author, flow: big }).catch((e) => e)
    expect(err).toBeInstanceOf(VersionError)
    expect(err.status).toBe(413)
    expect(mocks.canvasVersion.create).not.toHaveBeenCalled()
  })

  it("rejects the 201st named version with 409", async () => {
    mocks.canvasVersion.count.mockResolvedValue(200)
    const err = await createVersion({ projectId: "p1", kind: "MANUAL", author, flow: ROOM_FLOW }).catch((e) => e)
    expect(err).toBeInstanceOf(VersionError)
    expect(err.status).toBe(409)
  })

  it("deletes non-manual versions beyond the newest 50, never named ones", async () => {
    mocks.canvasVersion.findMany.mockResolvedValue([{ id: "old1" }, { id: "old2" }])
    await createVersion({ projectId: "p1", kind: "AI", label: "prompt", author: { id: null, name: "ArchFlow AI" }, flow: ROOM_FLOW })
    expect(mocks.canvasVersion.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { projectId: "p1", kind: { not: "MANUAL" } },
        orderBy: { createdAt: "desc" },
        skip: 50,
      })
    )
    expect(mocks.canvasVersion.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ["old1", "old2"] }, kind: { not: "MANUAL" } },
    })
  })

  it("never prunes the version being restored, even if it is the oldest", async () => {
    mocks.canvasVersion.findMany.mockResolvedValue([{ id: "target" }, { id: "old" }])
    await createVersion({ projectId: "p1", kind: "RESTORE", label: "x", author, flow: ROOM_FLOW, keepId: "target" })
    expect(mocks.canvasVersion.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ["old"] }, kind: { not: "MANUAL" } },
    })
  })

  it("checks the named-version cap under the project lock, so parallel saves can't exceed it", async () => {
    await createVersion({ projectId: "p1", kind: "MANUAL", author, flow: ROOM_FLOW })
    expect(mocks.executeRaw).toHaveBeenCalledTimes(1)
    expect(mocks.executeRaw.mock.invocationCallOrder[0]).toBeLessThan(mocks.canvasVersion.count.mock.invocationCallOrder[0])
  })

  it("does not prune after saving a named version", async () => {
    await createVersion({ projectId: "p1", kind: "MANUAL", author, flow: ROOM_FLOW })
    expect(mocks.canvasVersion.deleteMany).not.toHaveBeenCalled()
  })
})

describe("listVersions", () => {
  it("returns every version retention can keep, so old named versions stay reachable", async () => {
    await listVersions("p1")
    expect(mocks.canvasVersion.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: MAX_MANUAL_VERSIONS + MAX_AUTOMATIC_VERSIONS })
    )
  })
})
