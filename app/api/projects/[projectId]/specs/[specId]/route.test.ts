import { beforeEach, describe, expect, it, vi } from "vitest"
import { OWNER } from "@/test/helpers"

const mocks = vi.hoisted(() => ({
  hasAccess: { current: true },
  findFirst: vi.fn(),
  blobGet: vi.fn(),
}))

vi.mock("@/lib/project-access", () => ({
  getCurrentProjectIdentity: async () => OWNER,
  getAccessibleProject: async () => (mocks.hasAccess.current ? { id: "p1", name: "URL Shortener", role: "owner" } : null),
}))
vi.mock("@/lib/prisma", () => ({ prisma: { projectSpec: { findFirst: mocks.findFirst } } }))
vi.mock("@vercel/blob", () => ({ get: mocks.blobGet }))

import { GET } from "./route"
import { GET as DOWNLOAD } from "./download/route"

const ctx = { params: Promise.resolve({ projectId: "p1", specId: "s1" }) }
const req = () => new Request("http://localhost/api/projects/p1/specs/s1") as never

describe("GET spec content", () => {
  beforeEach(() => {
    mocks.hasAccess.current = true
  })

  it("serves the spec text stored in Postgres without touching Blob", async () => {
    mocks.findFirst.mockResolvedValue({ id: "s1", content: "# Spec", filePath: null, createdAt: new Date() })
    const res = await GET(req(), ctx)
    expect(res.status).toBe(200)
    expect(await res.text()).toBe("# Spec")
    expect(mocks.blobGet).not.toHaveBeenCalled()
  })

  it("falls back to Blob for specs created before specs moved to Postgres", async () => {
    mocks.findFirst.mockResolvedValue({ id: "s1", content: null, filePath: "https://blob/old.md", createdAt: new Date() })
    mocks.blobGet.mockResolvedValue({ statusCode: 200, stream: new Response("# Old").body })
    const res = await GET(req(), ctx)
    expect(await res.text()).toBe("# Old")
  })

  it("returns 404 without project access", async () => {
    mocks.hasAccess.current = false
    const res = await GET(req(), ctx)
    expect(res.status).toBe(404)
    expect(mocks.findFirst).not.toHaveBeenCalled()
  })

  it("downloads with a readable filename naming the project and date", async () => {
    mocks.findFirst.mockResolvedValue({
      id: "s1",
      content: "# Spec",
      filePath: null,
      createdAt: new Date("2026-11-28T14:05:00Z"),
    })
    const res = await DOWNLOAD(req(), ctx)
    expect(res.headers.get("Content-Disposition")).toBe('attachment; filename="url-shortener-spec-2026-11-28-1405.md"')
    expect(await res.text()).toBe("# Spec")
  })
})
