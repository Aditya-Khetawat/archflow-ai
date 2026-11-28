import { beforeEach, describe, expect, it, vi } from "vitest"
import { OWNER, STRANGER, project } from "@/test/helpers"

const mocks = vi.hoisted(() => ({
  userId: { current: null as string | null },
  findUnique: vi.fn(),
  deleteProject: vi.fn(),
  specs: vi.fn(),
  deleteTaskRuns: vi.fn(),
  deleteRoom: vi.fn(),
  delBlobs: vi.fn(),
}))

vi.mock("@clerk/nextjs/server", () => ({ auth: async () => ({ userId: mocks.userId.current }) }))
vi.mock("@/lib/prisma", () => ({
  prisma: {
    project: { findUnique: mocks.findUnique, delete: mocks.deleteProject, update: vi.fn() },
    projectSpec: { findMany: mocks.specs },
    taskRun: { deleteMany: mocks.deleteTaskRuns },
  },
}))
vi.mock("@/lib/liveblocks", () => ({ getLiveblocks: () => ({ deleteRoom: mocks.deleteRoom }) }))
vi.mock("@vercel/blob", () => ({ del: mocks.delBlobs }))

import { DELETE } from "./route"

const ctx = (projectId: string) => ({ params: Promise.resolve({ projectId }) })
const del = (id: string) => DELETE(new Request(`http://localhost/api/projects/${id}`, { method: "DELETE" }) as never, ctx(id))

describe("DELETE /api/projects/[projectId]", () => {
  beforeEach(() => {
    mocks.userId.current = OWNER.userId
    mocks.findUnique.mockResolvedValue({ ...project("p1"), canvasBlobUrl: "https://blob/canvas/p1.json" })
    mocks.specs.mockResolvedValue([{ filePath: "https://blob/specs/p1/1.md" }])
    mocks.deleteProject.mockResolvedValue({})
    mocks.deleteTaskRuns.mockResolvedValue({ count: 2 })
    mocks.deleteRoom.mockResolvedValue(undefined)
    mocks.delBlobs.mockResolvedValue(undefined)
  })

  it("forbids non-owners and deletes nothing", async () => {
    mocks.userId.current = STRANGER.userId
    const res = await del("p1")
    expect(res.status).toBe(403)
    expect(mocks.deleteProject).not.toHaveBeenCalled()
    expect(mocks.deleteRoom).not.toHaveBeenCalled()
  })

  it("removes the realtime room, stored files and task runs along with the project", async () => {
    const res = await del("p1")
    expect(res.status).toBe(204)
    expect(mocks.deleteProject).toHaveBeenCalledWith({ where: { id: "p1" } })
    expect(mocks.deleteRoom).toHaveBeenCalledWith("p1")
    expect(mocks.delBlobs).toHaveBeenCalledWith(["https://blob/canvas/p1.json", "https://blob/specs/p1/1.md"])
    expect(mocks.deleteTaskRuns).toHaveBeenCalledWith({ where: { projectId: "p1" } })
  })

  it("still succeeds when external cleanup fails (the project row is already gone)", async () => {
    mocks.deleteRoom.mockRejectedValue(new Error("liveblocks down"))
    mocks.delBlobs.mockRejectedValue(new Error("blob down"))
    const res = await del("p1")
    expect(res.status).toBe(204)
    expect(mocks.deleteProject).toHaveBeenCalled()
  })
})
