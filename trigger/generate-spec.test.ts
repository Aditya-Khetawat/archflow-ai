import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ create: vi.fn(), put: vi.fn() }))
vi.mock("@/lib/prisma", () => ({ prisma: { projectSpec: { create: mocks.create } } }))
vi.mock("@vercel/blob", () => ({ put: mocks.put }))

import { createSpec } from "./generate-spec"

const payload = {
  projectId: "p1",
  roomId: "p1",
  chatHistory: [{ role: "user" as const, content: "Design a URL shortener" }],
  nodes: [{ id: "api", data: { label: "API" } }],
  edges: [],
}

describe("createSpec", () => {
  beforeEach(() => {
    mocks.create.mockResolvedValue({ id: "spec_1" })
  })

  it("stores the generated Markdown in Postgres, without Blob", async () => {
    const result = await createSpec(payload, { generate: async () => "# URL shortener spec" })
    expect(mocks.create).toHaveBeenCalledWith({
      data: { projectId: "p1", content: "# URL shortener spec" },
      select: { id: true },
    })
    expect(mocks.put).not.toHaveBeenCalled()
    expect(result.specId).toBe("spec_1")
  })

  it("passes the canvas and conversation to the model", async () => {
    const generate = vi.fn<(prompt: string) => Promise<string>>(async () => "# Spec")
    await createSpec(payload, { generate })
    const prompt = generate.mock.calls[0][0]
    expect(prompt).toContain("API")
    expect(prompt).toContain("Design a URL shortener")
  })

  it("saves nothing when generation fails", async () => {
    await expect(
      createSpec(payload, {
        generate: async () => {
          throw new Error("quota")
        },
      })
    ).rejects.toThrow("quota")
    expect(mocks.create).not.toHaveBeenCalled()
  })

  it("rejects an empty model response instead of saving a blank spec", async () => {
    await expect(createSpec(payload, { generate: async () => "   " })).rejects.toThrow(/empty/i)
    expect(mocks.create).not.toHaveBeenCalled()
  })
})
