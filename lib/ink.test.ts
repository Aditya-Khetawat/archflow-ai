import { describe, expect, it } from "vitest"
import { contrastRatio, inkFor } from "./ink"

describe("inkFor", () => {
  it("puts dark ink on the light cursor colours", () => {
    for (const bg of ["#FF6B6B", "#4ECDC4", "#FFEAA7", "#DDA0DD", "#85C1E9"]) expect(inkFor(bg)).toBe("dark")
  })

  it("puts light ink on dark colours like the AI's violet", () => {
    expect(inkFor("#6457f9")).toBe("light")
    expect(inkFor("#10233D")).toBe("light")
  })

  it("always meets 4.5:1 for the palettes the app uses", () => {
    for (const bg of ["#FF6B6B", "#45B7D1", "#F7DC6F", "#BB8FCE", "#6457f9"]) {
      const ink = inkFor(bg) === "dark" ? "#0e100f" : "#ffffff"
      expect(contrastRatio(bg, ink)).toBeGreaterThanOrEqual(4.5)
    }
  })

  it("falls back to light ink for colours it can't read", () => {
    expect(inkFor("var(--color-text-primary)")).toBe("light")
  })
})
