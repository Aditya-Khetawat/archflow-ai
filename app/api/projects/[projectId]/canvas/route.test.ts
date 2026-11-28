import { beforeEach, describe, expect, it, vi } from "vitest"
import { OWNER } from "@/test/helpers"

const mocks = vi.hoisted(() => ({
  hasAccess: { current: true },
  findUnique: vi.fn(),
  blobGet: vi.fn(),
}))

vi.mock("@/lib/project-access", () => ({
  getCurrentProjectIdentity: async () => OWNER,
  userHasProjectAccess: async () => mocks.hasAccess.current,
}))
vi.mock("@/lib/prisma", () => ({ prisma: { project: { findUnique: mocks.findUnique } } }))
vi.mock("@vercel/blob", () => ({ get: mocks.blobGet }))

import * as route from "./route"

const ctx = { params: Promise.resolve({ projectId: "p1" }) }
const get = () => route.GET(new Request("http://localhost/api/projects/p1/canvas") as never, ctx)

describe("/api/projects/[projectId]/canvas", () => {
  beforeEach(() => {
    mocks.hasAccess.current = true
  })

  it("returns a legacy Blob snapshot for restoring older rooms", async () => {
    mocks.findUnique.mockResolvedValue({ canvasBlobUrl: "https://blob/canvas/p1.json" })
    mocks.blobGet.mockResolvedValue({ statusCode: 200, stream: new Response('{"nodes":[],"edges":[]}').body })
    const res = await get()
    expect(await res.json()).toEqual({ canvas: { nodes: [], edges: [] } })
  })

  it("does not leak internal error details", async () => {
    mocks.findUnique.mockResolvedValue({ canvasBlobUrl: "https://blob/canvas/p1.json" })
    mocks.blobGet.mockRejectedValue(new Error("Vercel Blob: Failed to fetch blob: 403 Forbidden"))
    const res = await get()
    expect(res.status).toBe(500)
    expect(JSON.stringify(await res.json())).not.toContain("Vercel Blob")
  })

  it("no longer accepts canvas writes; Liveblocks is the source of truth", () => {
    expect("PUT" in route).toBe(false)
  })
})
