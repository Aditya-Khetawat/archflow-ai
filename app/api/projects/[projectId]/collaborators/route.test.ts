import { beforeEach, describe, expect, it, vi } from "vitest"
import { jsonRequest, OWNER, STRANGER, project } from "@/test/helpers"

const mocks = vi.hoisted(() => ({
  userId: { current: null as string | null },
  findProject: vi.fn(),
  findCollaborator: vi.fn(),
  createCollaborator: vi.fn(),
  deleteCollaborator: vi.fn(),
}))

vi.mock("@clerk/nextjs/server", () => ({ auth: async () => ({ userId: mocks.userId.current }) }))
vi.mock("@/lib/project-access", () => ({
  getCurrentProjectIdentity: async () => ({ userId: mocks.userId.current, primaryEmailAddress: "owner@example.com" }),
}))
vi.mock("@/lib/project-collaborators", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/project-collaborators")>()),
  getProjectShareDetails: vi.fn(),
}))
vi.mock("@/lib/prisma", () => ({
  prisma: {
    project: { findUnique: mocks.findProject },
    projectCollaborator: {
      findUnique: mocks.findCollaborator,
      create: mocks.createCollaborator,
      delete: mocks.deleteCollaborator,
    },
  },
}))

import { DELETE, POST } from "./route"

const ctx = { params: Promise.resolve({ projectId: "p1" }) }
const invite = (email: unknown) => POST(jsonRequest("/api/projects/p1/collaborators", { email }), ctx)
const remove = (email: unknown) => DELETE(jsonRequest("/api/projects/p1/collaborators", { email }, "DELETE"), ctx)

describe("collaborators API", () => {
  beforeEach(() => {
    mocks.userId.current = OWNER.userId
    mocks.findProject.mockResolvedValue(project("p1"))
    mocks.findCollaborator.mockResolvedValue(null)
    mocks.createCollaborator.mockResolvedValue({})
    mocks.deleteCollaborator.mockResolvedValue({})
  })

  it("lets the owner invite by email, normalised to lowercase", async () => {
    const res = await invite("  Teammate@Example.COM ")
    expect(res.status).toBe(201)
    expect(mocks.createCollaborator).toHaveBeenCalledWith({ data: { projectId: "p1", email: "teammate@example.com" } })
  })

  it("rejects invalid emails", async () => {
    expect((await invite("not-an-email")).status).toBe(400)
    expect((await invite(42)).status).toBe(400)
    expect(mocks.createCollaborator).not.toHaveBeenCalled()
  })

  it("does not let the owner invite themselves", async () => {
    expect((await invite("owner@example.com")).status).toBe(400)
  })

  it("returns 409 for an existing collaborator", async () => {
    mocks.findCollaborator.mockResolvedValue({ id: "c1" })
    expect((await invite("teammate@example.com")).status).toBe(409)
  })

  it("only lets the owner manage access", async () => {
    mocks.userId.current = STRANGER.userId
    expect((await invite("teammate@example.com")).status).toBe(403)
    expect((await remove("teammate@example.com")).status).toBe(403)
    expect(mocks.createCollaborator).not.toHaveBeenCalled()
    expect(mocks.deleteCollaborator).not.toHaveBeenCalled()
  })

  it("removes a collaborator", async () => {
    mocks.findCollaborator.mockResolvedValue({ id: "c1" })
    const res = await remove("Teammate@example.com")
    expect(res.status).toBe(204)
    expect(mocks.deleteCollaborator).toHaveBeenCalledWith({
      where: { projectId_email: { projectId: "p1", email: "teammate@example.com" } },
    })
  })
})
