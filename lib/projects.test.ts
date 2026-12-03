import { beforeEach, describe, expect, it, vi } from "vitest"

const { project, projectCollaborator } = vi.hoisted(() => ({
  project: { findMany: vi.fn() },
  projectCollaborator: { findMany: vi.fn() },
}))
vi.mock("@/lib/prisma", () => ({ prisma: { project, projectCollaborator } }))

import { getProjectsForUser } from "./projects"

describe("getProjectsForUser", () => {
  beforeEach(() => {
    project.findMany.mockResolvedValue([{ id: "own-1", name: "Mine" }])
  })

  it("lists projects shared with the user's email", async () => {
    projectCollaborator.findMany.mockResolvedValue([{ project: { id: "s-1", name: "Shared" } }])
    const { owned, shared } = await getProjectsForUser("user_1", " Me@Example.com ")
    expect(owned).toEqual([{ id: "own-1", name: "Mine" }])
    expect(shared).toEqual([{ id: "s-1", name: "Shared" }])
    expect(projectCollaborator.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { email: "me@example.com" } }))
  })

  it("skips a shared project deleted while the list loads instead of returning null", async () => {
    // Prisma loads the related projects in a second query; one deleted in between comes back as null.
    projectCollaborator.findMany.mockResolvedValue([
      { project: { id: "s-1", name: "Shared" } },
      { project: null },
    ])
    const { shared } = await getProjectsForUser("user_1", "me@example.com")
    expect(shared).toEqual([{ id: "s-1", name: "Shared" }])
  })
})
