import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"
import { describe, expect, it } from "vitest"

/**
 * UI colours come from the theme tokens in app/globals.css (and diagram colours from
 * NODE_COLORS in types/canvas.ts), never from hex literals scattered through components.
 */
const ROOTS = ["app", "components"]
// Rendered outside the browser's CSS (ImageResponse), so they can't read theme variables.
const ALLOWED = new Set(["app/opengraph-image.tsx", "app/apple-icon.tsx"])
const HEX = /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?![0-9a-fA-F])/g

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (name === "generated" || name === "node_modules") return []
    if (statSync(path).isDirectory()) return tsxFiles(path)
    return path.endsWith(".tsx") ? [path] : []
  })
}

describe("design tokens", () => {
  it("components use theme tokens instead of hard-coded hex colours", () => {
    const offenders = ROOTS.flatMap(tsxFiles)
      .map((file) => relative(process.cwd(), file).replace(/\\/g, "/"))
      .filter((file) => !ALLOWED.has(file))
      .flatMap((file) =>
        readFileSync(file, "utf8")
          .split("\n")
          .flatMap((line, i) => (line.match(HEX) ?? []).map((hex) => `${file}:${i + 1} ${hex}`))
      )
    expect(offenders).toEqual([])
  })
})
