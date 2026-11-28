import { beforeEach, describe, expect, it, vi } from "vitest"
import { jsonRequest, OWNER } from "@/test/helpers"

const mocks = vi.hoisted(() => ({
  userId: { current: null as string | null },
  create: vi.fn(),
}))

vi.mock("@clerk/nextjs/server", () => ({ auth: async () => ({ userId: mocks.userId.current }) }))
vi.mock("@/lib/prisma", () => ({ prisma: { project: { create: mocks.create, findMany: vi.fn() } } }))

import { POST } from "./route"

describe("POST /api/projects", () => {
  beforeEach(() => {
    mocks.userId.current = OWNER.userId
    mocks.create.mockImplementation(async ({ data }) => ({ id: "cuid_generated", ...data }))
  })

  it("ignores a client-supplied id so deleted projects' rooms can't be reclaimed", async () => {
    const res = await POST(jsonRequest("/api/projects", { name: "My App", id: "someone-elses-old-room" }))
    expect(res.status).toBe(201)
    expect(mocks.create).toHaveBeenCalledWith({ data: { ownerId: OWNER.userId, name: "My App" } })
  })

  it("rejects names longer than 100 characters", async () => {
    const res = await POST(jsonRequest("/api/projects", { name: "x".repeat(101) }))
    expect(res.status).toBe(400)
    expect(mocks.create).not.toHaveBeenCalled()
  })
})
