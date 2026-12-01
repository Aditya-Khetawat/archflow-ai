import { beforeEach, describe, expect, it, vi } from "vitest"
import { OWNER } from "@/test/helpers"

const mocks = vi.hoisted(() => ({ hasAccess: { current: true }, findMany: vi.fn() }))

vi.mock("@/lib/project-access", () => ({
  getCurrentProjectIdentity: async () => OWNER,
  userHasProjectAccess: async () => mocks.hasAccess.current,
  getAccessibleProject: vi.fn(),
}))
vi.mock("@/lib/prisma", () => ({ prisma: { projectSpec: { findMany: mocks.findMany } } }))
vi.mock("@vercel/blob", () => ({ get: vi.fn() }))

import { GET } from "./route"

const ctx = { params: Promise.resolve({ projectId: "p1" }) }
const list = async () => GET(new Request("http://localhost/api/projects/p1/specs") as never, ctx)

describe("GET specs", () => {
  beforeEach(() => {
    mocks.hasAccess.current = true
    mocks.findMany.mockResolvedValue([
      { id: "s2", createdAt: new Date("2026-12-01T10:00:00Z"), content: "# Payments Platform Spec\n\nBody" },
      { id: "s1", createdAt: new Date("2026-11-28T10:00:00Z"), content: null },
    ])
  })

  it("titles each spec from its first heading, without sending the content", async () => {
    const body = (await (await list()).json()) as { id: string; title: string; content?: string }[]
    expect(body.map((s) => [s.id, s.title])).toEqual([
      ["s2", "Payments Platform Spec"],
      ["s1", "Technical spec"],
    ])
    expect(body[0]).not.toHaveProperty("content")
  })

  it("404s without project access", async () => {
    mocks.hasAccess.current = false
    expect((await list()).status).toBe(404)
  })
})
