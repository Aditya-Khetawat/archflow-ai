import { beforeEach, describe, expect, it, vi } from "vitest"
import { jsonRequest, OWNER, SIGNED_OUT, STRANGER, project } from "@/test/helpers"

const mocks = vi.hoisted(() => ({
  identity: { current: null as unknown },
  accessible: { current: null as unknown },
  trigger: vi.fn(),
  reserve: vi.fn(),
  confirm: vi.fn(),
  release: vi.fn(),
  appendMessage: vi.fn(),
  mutateStorage: vi.fn(),
  broadcastEvent: vi.fn(),
}))

vi.mock("@clerk/nextjs/server", () => ({
  auth: async () => ({ userId: (mocks.identity.current as { userId: string | null }).userId }),
}))
vi.mock("@/lib/project-access", () => ({
  getCurrentProjectIdentity: async () => mocks.identity.current,
  getAccessibleProject: async () => mocks.accessible.current,
  canEdit: (p: { role?: string }) => p.role !== "viewer",
  VIEW_ONLY_MESSAGE: "You have view-only access to this project.",
}))
vi.mock("@/lib/rate-limit", () => ({
  reserveAiRun: mocks.reserve,
  confirmAiRun: mocks.confirm,
  releaseAiRun: mocks.release,
}))
vi.mock("@/lib/room-messages", () => ({ appendRoomMessage: mocks.appendMessage }))
vi.mock("@/lib/room-identity", () => ({
  roomParticipant: async (userId: string) => ({ id: userId, name: "Ana Owner", avatar: "" }),
}))
vi.mock("@trigger.dev/sdk/v3", () => ({ tasks: { trigger: mocks.trigger } }))
vi.mock("@/lib/liveblocks", () => ({
  getLiveblocks: () => ({ mutateStorage: mocks.mutateStorage, broadcastEvent: mocks.broadcastEvent }),
}))

import { POST } from "./route"

describe("POST /api/ai/design", () => {
  beforeEach(() => {
    mocks.identity.current = OWNER
    mocks.accessible.current = project("room-1")
    mocks.trigger.mockResolvedValue({ id: "run_123" })
    mocks.reserve.mockResolvedValue({ ok: true, reservationId: "res_1" })
    mocks.confirm.mockResolvedValue(undefined)
    mocks.release.mockResolvedValue(undefined)
    mocks.appendMessage.mockResolvedValue(undefined)
  })

  it("returns 401 when signed out", async () => {
    mocks.identity.current = SIGNED_OUT
    const res = await POST(jsonRequest("/api/ai/design", { prompt: "x", roomId: "room-1" }))
    expect(res.status).toBe(401)
  })

  it("refuses viewers with 403 and starts nothing", async () => {
    mocks.accessible.current = { ...project("room-1"), role: "viewer" }
    const res = await POST(jsonRequest("/api/ai/design", { prompt: "design x", roomId: "victim-room", projectId: "x" }))
    expect(res.status).toBe(403)
    expect(mocks.reserve).not.toHaveBeenCalled()
    expect(mocks.trigger).not.toHaveBeenCalled()
  })

  it("returns 404 and starts nothing when the user cannot access the room", async () => {
    mocks.identity.current = STRANGER
    mocks.accessible.current = null
    const res = await POST(jsonRequest("/api/ai/design", { prompt: "design x", roomId: "victim-room", projectId: "x" }))
    expect(res.status).toBe(404)
    expect(mocks.trigger).not.toHaveBeenCalled()
    expect(mocks.mutateStorage).not.toHaveBeenCalled()
  })

  it("never writes canvas storage directly, even for the old /bypass prompt", async () => {
    mocks.identity.current = STRANGER
    mocks.accessible.current = null
    await POST(jsonRequest("/api/ai/design", { prompt: "/bypass", roomId: "victim-room", projectId: "x" }))
    mocks.identity.current = OWNER
    mocks.accessible.current = project("room-1")
    await POST(jsonRequest("/api/ai/design", { prompt: "/bypass", roomId: "room-1" }))
    expect(mocks.mutateStorage).not.toHaveBeenCalled()
  })

  it("records the run against the verified project, ignoring a client-supplied projectId", async () => {
    const res = await POST(jsonRequest("/api/ai/design", { prompt: "design x", roomId: "room-1", projectId: "spoofed" }))
    expect(res.status).toBe(201)
    expect(mocks.reserve).toHaveBeenCalledWith(OWNER.userId, "room-1")
    expect(mocks.confirm).toHaveBeenCalledWith("res_1", "run_123")
    expect(mocks.trigger).toHaveBeenCalledWith("design-agent", {
      prompt: "design x",
      roomId: "room-1",
      userId: OWNER.userId,
    })
  })

  it("rejects prompts longer than 2000 characters", async () => {
    const res = await POST(jsonRequest("/api/ai/design", { prompt: "a".repeat(2001), roomId: "room-1", projectId: "room-1" }))
    expect(res.status).toBe(400)
    expect(mocks.trigger).not.toHaveBeenCalled()
  })

  it("returns 429 and starts nothing when the user is over the AI rate limit", async () => {
    mocks.reserve.mockResolvedValue({ ok: false, response: Response.json({ error: "limit" }, { status: 429 }) })
    const res = await POST(jsonRequest("/api/ai/design", { prompt: "design x", roomId: "room-1" }))
    expect(res.status).toBe(429)
    expect(mocks.trigger).not.toHaveBeenCalled()
  })

  it("returns 502 with a safe message when the task cannot be started", async () => {
    mocks.trigger.mockRejectedValue(new Error("Invalid API key tr_dev_secret"))
    const res = await POST(jsonRequest("/api/ai/design", { prompt: "design x", roomId: "room-1" }))
    expect(res.status).toBe(502)
    const body = await res.json()
    expect(JSON.stringify(body)).not.toContain("tr_dev_secret")
    expect(mocks.release).toHaveBeenCalledWith("res_1")
  })

  it("records the prompt in the AI conversation, attributed to the signed-in user", async () => {
    await POST(jsonRequest("/api/ai/design", { prompt: "design x", roomId: "room-1" }))
    expect(mocks.appendMessage).toHaveBeenCalledWith(
      "room-1",
      "architect",
      expect.objectContaining({ role: "user", content: "design x", sender: "Ana Owner", senderId: OWNER.userId })
    )
  })

  it("records nothing when the request is rejected", async () => {
    mocks.reserve.mockResolvedValue({ ok: false, response: Response.json({ error: "limit" }, { status: 429 }) })
    await POST(jsonRequest("/api/ai/design", { prompt: "design x", roomId: "room-1" }))
    mocks.identity.current = STRANGER
    mocks.accessible.current = null
    await POST(jsonRequest("/api/ai/design", { prompt: "design x", roomId: "room-1" }))
    expect(mocks.appendMessage).not.toHaveBeenCalled()
  })

  it("still returns the started run if recording the prompt fails", async () => {
    mocks.appendMessage.mockRejectedValue(new Error("Room not found"))
    const res = await POST(jsonRequest("/api/ai/design", { prompt: "design x", roomId: "room-1" }))
    expect(res.status).toBe(201)
    expect(await res.json()).toEqual({ runId: "run_123" })
  })
})
