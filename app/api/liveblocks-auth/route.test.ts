import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { jsonRequest, OWNER, SIGNED_OUT, STRANGER } from "@/test/helpers"

const mocks = vi.hoisted(() => ({
  identity: { current: null as unknown },
  hasAccess: { current: false },
  role: { current: "owner" as string },
  prepareSession: vi.fn(),
  allow: vi.fn(),
  authorize: vi.fn(),
  updateRoom: vi.fn(),
  identifyUser: vi.fn(),
  getOrCreateRoom: vi.fn(),
}))

vi.mock("@clerk/nextjs/server", () => ({
  currentUser: async () => ({ fullName: "Owner", imageUrl: "https://img", primaryEmailAddress: null }),
}))
vi.mock("@/lib/project-access", () => ({
  getCurrentProjectIdentity: async () => mocks.identity.current,
  userHasProjectAccess: async () => mocks.hasAccess.current,
  getAccessibleProject: async (id: string) => (mocks.hasAccess.current ? { id, role: mocks.role.current } : null),
  canEdit: (p: { role?: string }) => p.role !== "viewer",
}))
vi.mock("@/lib/liveblocks", () => ({
  getUserColor: () => "#fff",
  getLiveblocks: () => ({
    prepareSession: mocks.prepareSession,
    updateRoom: mocks.updateRoom,
    identifyUser: mocks.identifyUser,
    getOrCreateRoom: mocks.getOrCreateRoom,
  }),
}))

import { POST } from "./route"

describe("POST /api/liveblocks-auth", () => {
  beforeEach(() => {
    mocks.identity.current = OWNER
    mocks.hasAccess.current = true
    mocks.role.current = "owner"
    const session = { FULL_ACCESS: ["*:write"], READ_ACCESS: ["*:read"], allow: mocks.allow, authorize: mocks.authorize }
    mocks.allow.mockReturnValue(session)
    mocks.prepareSession.mockReturnValue(session)
    mocks.authorize.mockResolvedValue({ status: 200, body: '{"token":"t"}' })
  })

  it("returns 401 when signed out", async () => {
    mocks.identity.current = SIGNED_OUT
    const res = await POST(jsonRequest("/api/liveblocks-auth", { room: "p1" }))
    expect(res.status).toBe(401)
  })

  it("returns 403 and issues no token without project access", async () => {
    mocks.identity.current = STRANGER
    mocks.hasAccess.current = false
    const res = await POST(jsonRequest("/api/liveblocks-auth", { room: "p1" }))
    expect(res.status).toBe(403)
    expect(mocks.prepareSession).not.toHaveBeenCalled()
    expect(mocks.identifyUser).not.toHaveBeenCalled()
  })

  it("issues a token scoped to the requested room only", async () => {
    const res = await POST(jsonRequest("/api/liveblocks-auth", { room: "p1" }))
    expect(res.status).toBe(200)
    expect(mocks.prepareSession).toHaveBeenCalledWith(OWNER.userId, expect.anything())
    expect(mocks.allow).toHaveBeenCalledTimes(1)
    expect(mocks.allow).toHaveBeenCalledWith("p1", ["*:write"])
  })

  it("gives viewers a read-only token, so the server enforces it", async () => {
    mocks.role.current = "viewer"
    const res = await POST(jsonRequest("/api/liveblocks-auth", { room: "p1" }))
    expect(res.status).toBe(200)
    expect(mocks.allow).toHaveBeenCalledWith("p1", ["*:read"])
  })

  it("gives editors full access", async () => {
    mocks.role.current = "editor"
    await POST(jsonRequest("/api/liveblocks-auth", { room: "p1" }))
    expect(mocks.allow).toHaveBeenCalledWith("p1", ["*:write"])
  })

  describe("public demo room", () => {
    beforeEach(() => {
      process.env.DEMO_PROJECT_ID = "demo-room"
    })
    afterEach(() => {
      delete process.env.DEMO_PROJECT_ID
    })

    it("gives signed-out visitors read-only access to the demo room", async () => {
      mocks.identity.current = SIGNED_OUT
      const res = await POST(jsonRequest("/api/liveblocks-auth", { room: "demo-room" }))
      expect(res.status).toBe(200)
      expect(mocks.prepareSession).toHaveBeenCalledWith(expect.stringMatching(/^demo-viewer-/), expect.anything())
      expect(mocks.allow).toHaveBeenCalledWith("demo-room", ["*:read"])
    })

    it("gives signed-in non-members read-only access to the demo room", async () => {
      mocks.identity.current = STRANGER
      mocks.hasAccess.current = false
      await POST(jsonRequest("/api/liveblocks-auth", { room: "demo-room" }))
      expect(mocks.allow).toHaveBeenCalledWith("demo-room", ["*:read"])
    })

    it("never exposes a signed-in visitor's user ID to other viewers", async () => {
      mocks.identity.current = STRANGER
      mocks.hasAccess.current = false
      await POST(jsonRequest("/api/liveblocks-auth", { room: "demo-room" }))
      const viewerId = mocks.prepareSession.mock.calls[0][0] as string
      expect(viewerId).not.toContain(STRANGER.userId)
    })

    it("shows members anonymously in the public demo room (no name, email or avatar)", async () => {
      mocks.identity.current = OWNER
      mocks.hasAccess.current = true
      await POST(jsonRequest("/api/liveblocks-auth", { room: "demo-room" }))
      const [sessionUserId, { userInfo }] = mocks.prepareSession.mock.calls[0]
      expect(sessionUserId).not.toContain(OWNER.userId)
      expect(userInfo).toEqual(expect.objectContaining({ name: "Project owner", avatar: "" }))
      expect(JSON.stringify(userInfo)).not.toContain("@")
      expect(mocks.allow).toHaveBeenCalledWith("demo-room", ["*:write"])
    })

    it("still refuses signed-out visitors for every other room", async () => {
      mocks.identity.current = SIGNED_OUT
      const res = await POST(jsonRequest("/api/liveblocks-auth", { room: "p1" }))
      expect(res.status).toBe(401)
      expect(mocks.prepareSession).not.toHaveBeenCalled()
    })

    it("treats every room as private when no demo is configured", async () => {
      delete process.env.DEMO_PROJECT_ID
      mocks.identity.current = SIGNED_OUT
      const res = await POST(jsonRequest("/api/liveblocks-auth", { room: "demo-room" }))
      expect(res.status).toBe(401)
    })
  })

  it("does not persist per-user room permissions (removal must revoke access)", async () => {
    await POST(jsonRequest("/api/liveblocks-auth", { room: "p1" }))
    expect(mocks.updateRoom).not.toHaveBeenCalled()
    expect(mocks.identifyUser).not.toHaveBeenCalled()
  })
})
