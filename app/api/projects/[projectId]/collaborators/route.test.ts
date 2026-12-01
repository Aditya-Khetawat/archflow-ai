import { beforeEach, describe, expect, it, vi } from "vitest"
import { jsonRequest, OWNER, STRANGER, project } from "@/test/helpers"

const mocks = vi.hoisted(() => ({
  userId: { current: null as string | null },
  findProject: vi.fn(),
  findCollaborator: vi.fn(),
  createCollaborator: vi.fn(),
  deleteCollaborator: vi.fn(),
  updateCollaborator: vi.fn(),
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
      update: mocks.updateCollaborator,
    },
  },
}))

import { DELETE, PATCH, POST } from "./route"

const ctx = { params: Promise.resolve({ projectId: "p1" }) }
const invite = (email: unknown) => POST(jsonRequest("/api/projects/p1/collaborators", { email }), ctx)
const inviteAs = (email: string, role: unknown) => POST(jsonRequest("/api/projects/p1/collaborators", { email, role }), ctx)
const changeRole = (email: unknown, role: unknown) =>
  PATCH(jsonRequest("/api/projects/p1/collaborators", { email, role }, "PATCH"), ctx)
const remove = (email: unknown) => DELETE(jsonRequest("/api/projects/p1/collaborators", { email }, "DELETE"), ctx)

describe("collaborators API", () => {
  beforeEach(() => {
    mocks.userId.current = OWNER.userId
    mocks.findProject.mockResolvedValue(project("p1"))
    mocks.findCollaborator.mockResolvedValue(null)
    mocks.createCollaborator.mockResolvedValue({})
    mocks.deleteCollaborator.mockResolvedValue({})
    mocks.updateCollaborator.mockResolvedValue({})
  })

  it("lets the owner invite by email, normalised to lowercase, as an editor by default", async () => {
    const res = await invite("  Teammate@Example.COM ")
    expect(res.status).toBe(201)
    expect(mocks.createCollaborator).toHaveBeenCalledWith({
      data: { projectId: "p1", email: "teammate@example.com", role: "EDITOR" },
    })
  })

  it("invites a viewer", async () => {
    expect((await inviteAs("viewer@example.com", "viewer")).status).toBe(201)
    expect(mocks.createCollaborator).toHaveBeenCalledWith({
      data: { projectId: "p1", email: "viewer@example.com", role: "VIEWER" },
    })
  })

  it("rejects unknown roles", async () => {
    expect((await inviteAs("x@example.com", "admin")).status).toBe(400)
    expect(mocks.createCollaborator).not.toHaveBeenCalled()
  })

  it("lets the owner change a collaborator's role", async () => {
    mocks.findCollaborator.mockResolvedValue({ id: "c1" })
    expect((await changeRole("Teammate@example.com", "viewer")).status).toBe(200)
    expect(mocks.updateCollaborator).toHaveBeenCalledWith({
      where: { projectId_email: { projectId: "p1", email: "teammate@example.com" } },
      data: { role: "VIEWER" },
    })
  })

  it("404s when changing the role of someone without access", async () => {
    expect((await changeRole("nobody@example.com", "editor")).status).toBe(404)
    expect(mocks.updateCollaborator).not.toHaveBeenCalled()
  })

  it("only lets the owner change roles", async () => {
    mocks.userId.current = STRANGER.userId
    expect((await changeRole("teammate@example.com", "viewer")).status).toBe(403)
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
