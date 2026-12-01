import { beforeEach, describe, expect, it, vi } from "vitest"
import { jsonRequest, OWNER, project } from "@/test/helpers"

const mocks = vi.hoisted(() => ({
  userId: { current: null as string | null },
  getAccessibleProject: vi.fn(),
  createVersion: vi.fn(),
  listVersions: vi.fn(),
  getVersion: vi.fn(),
  maybeCheckpoint: vi.fn(),
  readRoomFlow: vi.fn(),
}))

vi.mock("@clerk/nextjs/server", () => ({
  currentUser: async () => ({ fullName: "Ada Lovelace", primaryEmailAddress: { emailAddress: "ada@example.com" } }),
}))
vi.mock("@/lib/project-access", async (importOriginal) => ({
  canEdit: (await importOriginal<typeof import("@/lib/project-access")>()).canEdit,
  VIEW_ONLY_MESSAGE: "view-only",
  getCurrentProjectIdentity: async () => ({ userId: mocks.userId.current, primaryEmailAddress: "owner@example.com" }),
  getAccessibleProject: mocks.getAccessibleProject,
}))
vi.mock("@/lib/canvas-versions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/canvas-versions")>()),
  createVersion: mocks.createVersion,
  listVersions: mocks.listVersions,
  getVersion: mocks.getVersion,
  maybeCheckpoint: mocks.maybeCheckpoint,
  readRoomFlow: mocks.readRoomFlow,
}))

import { VersionError } from "@/lib/canvas-versions"
import { GET as listRoute, POST as saveRoute } from "./route"
import { POST as checkpointRoute } from "./checkpoint/route"
import { GET as getRoute } from "./[versionId]/route"
import { POST as restoreRoute } from "./[versionId]/restore/route"

const ctx = { params: Promise.resolve({ projectId: "p1" }) }
const vctx = { params: Promise.resolve({ projectId: "p1", versionId: "v1" }) }
const empty = (path: string) => new Request(`http://localhost${path}`, { method: "POST" })

const summary = {
  id: "v1",
  kind: "MANUAL",
  label: "Baseline",
  createdByName: "Ada Lovelace",
  nodeCount: 1,
  edgeCount: 0,
  createdAt: new Date("2026-12-01T10:00:00Z"),
}
const TARGET = { ...summary, data: { nodes: { a: { id: "a" } }, edges: {} } }
const CURRENT = { nodes: { a: { id: "a" }, b: { id: "b" } }, edges: {} }

const calls = {
  list: () => listRoute(new Request("http://localhost/api/projects/p1/versions"), ctx),
  save: (body: unknown) => saveRoute(jsonRequest("/api/projects/p1/versions", body), ctx),
  checkpoint: () => checkpointRoute(empty("/api/projects/p1/versions/checkpoint"), ctx),
  get: () => getRoute(new Request("http://localhost/api/projects/p1/versions/v1"), vctx),
  restore: () => restoreRoute(empty("/api/projects/p1/versions/v1/restore"), vctx),
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.userId.current = OWNER.userId
  mocks.getAccessibleProject.mockResolvedValue(project("p1"))
  mocks.createVersion.mockResolvedValue(summary)
  mocks.listVersions.mockResolvedValue([summary])
  mocks.getVersion.mockResolvedValue(TARGET)
  mocks.maybeCheckpoint.mockResolvedValue({ saved: true })
  mocks.readRoomFlow.mockResolvedValue(CURRENT)
})

describe("version routes", () => {
  for (const [name, call] of Object.entries(calls)) {
    it(`${name}: 401 when signed out`, async () => {
      mocks.userId.current = null
      expect((await call({})).status).toBe(401)
    })

    it(`${name}: 404 for someone who isn't on the project, without touching versions`, async () => {
      mocks.getAccessibleProject.mockResolvedValue(null)
      expect((await call({})).status).toBe(404)
      for (const fn of [mocks.createVersion, mocks.listVersions, mocks.getVersion, mocks.maybeCheckpoint, mocks.readRoomFlow]) {
        expect(fn).not.toHaveBeenCalled()
      }
    })
  }
})

describe("viewers", () => {
  beforeEach(() => mocks.getAccessibleProject.mockResolvedValue({ ...project("p1"), role: "viewer" }))

  it("can read history", async () => {
    expect((await calls.list()).status).toBe(200)
    expect((await calls.get()).status).toBe(200)
  })

  it("can't save, autosave or restore", async () => {
    expect((await calls.save({ label: "x" })).status).toBe(403)
    expect((await calls.checkpoint()).status).toBe(403)
    expect((await calls.restore()).status).toBe(403)
    expect(mocks.createVersion).not.toHaveBeenCalled()
    expect(mocks.maybeCheckpoint).not.toHaveBeenCalled()
  })
})

describe("GET versions", () => {
  it("lists versions without canvas data", async () => {
    const res = await calls.list()
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.versions).toHaveLength(1)
    expect(body.versions[0]).not.toHaveProperty("data")
    expect(mocks.listVersions).toHaveBeenCalledWith("p1")
  })
})

describe("POST versions", () => {
  it("saves a named version of the room's current canvas as the signed-in user", async () => {
    const res = await calls.save({ label: "  v1 " })
    expect(res.status).toBe(201)
    expect(mocks.createVersion).toHaveBeenCalledWith({
      projectId: "p1",
      kind: "MANUAL",
      label: "v1",
      author: { id: OWNER.userId, name: "Ada Lovelace" },
      flow: CURRENT,
    })
  })

  it("saves a before-AI version, labelled with the prompt, when an editor applies an AI proposal", async () => {
    expect((await calls.save({ kind: "ai", label: "add a cache" })).status).toBe(201)
    expect(mocks.createVersion).toHaveBeenCalledWith(expect.objectContaining({ kind: "AI", label: "add a cache" }))
  })

  it("rejects unknown version kinds", async () => {
    expect((await calls.save({ kind: "auto" })).status).toBe(400)
  })

  it("allows saving without a name", async () => {
    expect((await calls.save({})).status).toBe(201)
    expect(mocks.createVersion).toHaveBeenCalledWith(expect.objectContaining({ label: null }))
  })

  it("rejects empty or over-long names", async () => {
    expect((await calls.save({ label: "   " })).status).toBe(400)
    expect((await calls.save({ label: "x".repeat(81) })).status).toBe(400)
    expect(mocks.createVersion).not.toHaveBeenCalled()
  })

  it("passes version limits through with their message", async () => {
    mocks.createVersion.mockRejectedValue(new VersionError(409, "Too many"))
    const res = await calls.save({ label: "v" })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: "Too many" })
  })
})

describe("POST versions/checkpoint", () => {
  it("returns the checkpoint decision", async () => {
    mocks.maybeCheckpoint.mockResolvedValue({ saved: false, reason: "recent" })
    const res = await calls.checkpoint()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ saved: false, reason: "recent" })
    expect(mocks.maybeCheckpoint).toHaveBeenCalledWith("p1", { final: false })
  })

  it("treats ?final=1 (an editor leaving) as a final checkpoint", async () => {
    await checkpointRoute(empty("/api/projects/p1/versions/checkpoint?final=1"), ctx)
    expect(mocks.maybeCheckpoint).toHaveBeenCalledWith("p1", { final: true })
  })
})

describe("GET versions/[versionId]", () => {
  it("returns the version with its canvas", async () => {
    const body = await (await calls.get()).json()
    expect(body.version.data).toEqual(TARGET.data)
    expect(mocks.getVersion).toHaveBeenCalledWith("p1", "v1")
  })

  it("404s for a version that isn't in this project", async () => {
    mocks.getVersion.mockResolvedValue(null)
    expect((await calls.get()).status).toBe(404)
  })
})

describe("POST versions/[versionId]/restore", () => {
  it("saves the current canvas as a before-restore version, then returns the target canvas", async () => {
    const res = await calls.restore()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ data: TARGET.data })
    expect(mocks.createVersion).toHaveBeenCalledWith({
      projectId: "p1",
      kind: "RESTORE",
      label: "Before restoring Baseline",
      author: { id: OWNER.userId, name: "Ada Lovelace" },
      flow: CURRENT,
      keepId: "v1",
    })
  })

  it.each([
    [{ kind: "AUTO", label: null }, "Before restoring an autosave"],
    [{ kind: "AI", label: "add a cache" }, "Before restoring the canvas from before an AI change"],
    [{ kind: "RESTORE", label: "Before restoring Baseline" }, "Before restoring an earlier backup"],
    [{ kind: "MANUAL", label: null }, "Before restoring a saved version"],
  ])("labels the backup clearly when restoring %o", async (target, label) => {
    mocks.getVersion.mockResolvedValue({ ...TARGET, ...target })
    await calls.restore()
    expect(mocks.createVersion).toHaveBeenCalledWith(expect.objectContaining({ label }))
  })

  it("returns no canvas when the current one couldn't be saved", async () => {
    mocks.createVersion.mockRejectedValue(new Error("db down"))
    const res = await calls.restore()
    expect(res.status).toBe(500)
    expect(await res.json()).not.toHaveProperty("data")
  })

  it("404s for an unknown version without saving anything", async () => {
    mocks.getVersion.mockResolvedValue(null)
    expect((await calls.restore()).status).toBe(404)
    expect(mocks.createVersion).not.toHaveBeenCalled()
  })
})
