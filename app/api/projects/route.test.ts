import { beforeEach, describe, expect, it, vi } from "vitest"
import { jsonRequest, OWNER } from "@/test/helpers"

const mocks = vi.hoisted(() => ({
  userId: { current: null as string | null },
  create: vi.fn(),
  createRoom: vi.fn(),
  initializeStorage: vi.fn(),
}))

vi.mock("@clerk/nextjs/server", () => ({ auth: async () => ({ userId: mocks.userId.current }) }))
vi.mock("@/lib/liveblocks", () => ({ getLiveblocks: () => ({ createRoom: mocks.createRoom, initializeStorageDocument: mocks.initializeStorage }) }))
vi.mock("@/lib/prisma", () => ({ prisma: { project: { create: mocks.create, findMany: vi.fn() } } }))

import { POST } from "./route"

describe("POST /api/projects", () => {
  beforeEach(() => {
    mocks.userId.current = OWNER.userId
    mocks.create.mockImplementation(async ({ data }) => ({ id: "cuid_generated", ...data }))
    mocks.createRoom.mockResolvedValue({})
    mocks.initializeStorage.mockResolvedValue({})
  })

  it("ignores a client-supplied id so deleted projects' rooms can't be reclaimed", async () => {
    const res = await POST(jsonRequest("/api/projects", { name: "My App", id: "someone-elses-old-room" }))
    expect(res.status).toBe(201)
    expect(mocks.create).toHaveBeenCalledWith({ data: { ownerId: OWNER.userId, name: "My App" } })
  })

  it("creates the project's private realtime room up front", async () => {
    await POST(jsonRequest("/api/projects", { name: "My App" }))
    expect(mocks.createRoom).toHaveBeenCalledWith("cuid_generated", { defaultAccesses: [] })
  })

  it("initialises the room's full storage structure, so server-side writes never create it", async () => {
    await POST(jsonRequest("/api/projects", { name: "My App" }))
    const [roomId, doc] = mocks.initializeStorage.mock.calls[0]
    expect(roomId).toBe("cuid_generated")
    const map = { liveblocksType: "LiveMap", data: {} }
    expect(doc).toEqual({
      liveblocksType: "LiveObject",
      data: {
        flow: { liveblocksType: "LiveObject", data: { nodes: map, edges: map } },
        chat: map,
        architect: map,
        snapshots: map,
      },
    })
  })

  it("rejects names longer than 100 characters", async () => {
    const res = await POST(jsonRequest("/api/projects", { name: "x".repeat(101) }))
    expect(res.status).toBe(400)
    expect(mocks.create).not.toHaveBeenCalled()
  })
})
