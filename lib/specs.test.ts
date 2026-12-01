import { describe, expect, it, vi } from "vitest"

vi.mock("@/lib/prisma", () => ({ prisma: {} }))
vi.mock("@/lib/project-access", () => ({ getCurrentProjectIdentity: vi.fn(), getAccessibleProject: vi.fn() }))
vi.mock("@vercel/blob", () => ({ get: vi.fn() }))

import { specFilename, specTitle } from "./specs"

describe("specTitle", () => {
  it("uses the spec's first heading", () => {
    expect(specTitle("Intro line\n\n# URL Shortener Technical Specification\n\n## Overview")).toBe(
      "URL Shortener Technical Specification"
    )
  })

  it("strips Markdown formatting from the heading", () => {
    expect(specTitle("# **Payments** _Platform_ `v2`")).toBe("Payments Platform v2")
  })

  it("keeps titles short", () => {
    expect(specTitle(`# ${"Very long title ".repeat(10)}`).length).toBeLessThanOrEqual(80)
  })

  it("falls back for specs without a heading or without stored content", () => {
    expect(specTitle("## Only a subheading")).toBe("Technical spec")
    expect(specTitle(null)).toBe("Technical spec")
  })
})

describe("specFilename", () => {
  it("names the file after the project and the time it was generated (UTC)", () => {
    expect(specFilename(new Date("2026-12-01T14:05:09Z"), "URL Shortener v2!")).toBe("url-shortener-v2-spec-2026-12-01-1405.md")
  })

  it("still works without a usable project name", () => {
    expect(specFilename(new Date("2026-12-01T14:05:09Z"), "!!!")).toBe("spec-2026-12-01-1405.md")
  })
})
