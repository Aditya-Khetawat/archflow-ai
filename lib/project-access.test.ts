import { beforeEach, describe, expect, it, vi } from "vitest"
import { OWNER, project } from "@/test/helpers"

const mocks = vi.hoisted(() => ({ findFirst: vi.fn() }))

vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn(), currentUser: vi.fn() }))
vi.mock("@/lib/prisma", () => ({ prisma: { project: { findFirst: mocks.findFirst } } }))

import { canEdit, getAccessibleProject } from "./project-access"

const COLLABORATOR = { userId: "user_collab", primaryEmailAddress: "collab@example.com" }

describe("getAccessibleProject roles", () => {
  beforeEach(() => mocks.findFirst.mockReset())

  it("makes the owner the owner", async () => {
    mocks.findFirst.mockResolvedValue({ ...project("p1"), collaborators: [] })
    const p = await getAccessibleProject("p1", OWNER)
    expect(p?.role).toBe("owner")
    expect(p).not.toHaveProperty("collaborators")
  })

  it("gives collaborators their stored role", async () => {
    mocks.findFirst.mockResolvedValue({ ...project("p1"), collaborators: [{ role: "VIEWER" }] })
    expect((await getAccessibleProject("p1", COLLABORATOR))?.role).toBe("viewer")

    mocks.findFirst.mockResolvedValue({ ...project("p1"), collaborators: [{ role: "EDITOR" }] })
    expect((await getAccessibleProject("p1", COLLABORATOR))?.role).toBe("editor")
  })

  it("looks up only the signed-in user's own collaborator row", async () => {
    mocks.findFirst.mockResolvedValue(null)
    await getAccessibleProject("p1", COLLABORATOR)
    expect(mocks.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        include: {
          collaborators: {
            where: { email: { equals: "collab@example.com", mode: "insensitive" } },
            select: { role: true },
            take: 1,
          },
        },
      })
    )
  })

  it("returns null without access", async () => {
    mocks.findFirst.mockResolvedValue(null)
    expect(await getAccessibleProject("p1", COLLABORATOR)).toBeNull()
  })
})

describe("canEdit", () => {
  it("lets owners and editors edit, not viewers", () => {
    expect(canEdit({ role: "owner" })).toBe(true)
    expect(canEdit({ role: "editor" })).toBe(true)
    expect(canEdit({ role: "viewer" })).toBe(false)
  })
})
