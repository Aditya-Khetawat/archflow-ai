import { beforeEach, describe, expect, it, vi } from "vitest"
import { OWNER, STRANGER, project } from "@/test/helpers"

const mocks = vi.hoisted(() => ({
  userId: { current: null as string | null },
  findUnique: vi.fn(),
  deleteProject: vi.fn(),
  specs: vi.fn(),
  deleteRoom: vi.fn(),
  delBlobs: vi.fn(),
  update: vi.fn(),
}))

vi.mock("@clerk/nextjs/server", () => ({ auth: async () => ({ userId: mocks.userId.current }) }))
vi.mock("@/lib/prisma", () => ({
  prisma: {
    project: { findUnique: mocks.findUnique, delete: mocks.deleteProject, update: mocks.update },
    projectSpec: { findMany: mocks.specs },
  },
}))
vi.mock("@/lib/liveblocks", () => ({ getLiveblocks: () => ({ deleteRoom: mocks.deleteRoom }) }))
vi.mock("@vercel/blob", () => ({ del: mocks.delBlobs }))

import { DELETE, PATCH } from "./route"

const ctx = (projectId: string) => ({ params: Promise.resolve({ projectId }) })
const del = (id: string) => DELETE(new Request(`http://localhost/api/projects/${id}`, { method: "DELETE" }) as never, ctx(id))

describe("DELETE /api/projects/[projectId]", () => {
  beforeEach(() => {
    mocks.userId.current = OWNER.userId
    mocks.findUnique.mockResolvedValue({ ...project("p1"), canvasBlobUrl: "https://blob/canvas/p1.json" })
    mocks.specs.mockResolvedValue([{ filePath: "https://blob/specs/p1/1.md" }])
    mocks.deleteProject.mockResolvedValue({})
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

  it("removes the realtime room and stored files along with the project", async () => {
    const res = await del("p1")
    expect(res.status).toBe(204)
    expect(mocks.deleteProject).toHaveBeenCalledWith({ where: { id: "p1" } })
    expect(mocks.deleteRoom).toHaveBeenCalledWith("p1")
    expect(mocks.delBlobs).toHaveBeenCalledWith(["https://blob/canvas/p1.json", "https://blob/specs/p1/1.md"])
  })

  it("still succeeds when external cleanup fails (the project row is already gone)", async () => {
    mocks.deleteRoom.mockRejectedValue(new Error("liveblocks down"))
    mocks.delBlobs.mockRejectedValue(new Error("blob down"))
    const res = await del("p1")
    expect(res.status).toBe(204)
    expect(mocks.deleteProject).toHaveBeenCalled()
  })
})

describe("PATCH /api/projects/[projectId]", () => {
  const patch = (body: unknown) =>
    PATCH(
      new Request("http://localhost/api/projects/p1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }) as never,
      ctx("p1")
    )

  beforeEach(() => {
    mocks.userId.current = OWNER.userId
    mocks.findUnique.mockResolvedValue(project("p1"))
    mocks.update.mockImplementation(async ({ data }) => ({ ...project("p1"), ...data }))
  })

  it("renames the project for its owner", async () => {
    const res = await patch({ name: "  New name  " })
    expect(res.status).toBe(200)
    expect(mocks.update).toHaveBeenCalledWith({ where: { id: "p1" }, data: { name: "New name" } })
  })

  it("rejects names longer than 100 characters, like project creation does", async () => {
    const res = await patch({ name: "x".repeat(101) })
    expect(res.status).toBe(400)
    expect(mocks.update).not.toHaveBeenCalled()
  })

  it("forbids non-owners", async () => {
    mocks.userId.current = STRANGER.userId
    const res = await patch({ name: "Hijacked" })
    expect(res.status).toBe(403)
    expect(mocks.update).not.toHaveBeenCalled()
  })
})
