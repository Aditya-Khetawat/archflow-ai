import { describe, expect, it } from "vitest"
import { checkpointSettled } from "./useVersionCheckpoints"

describe("checkpointSettled", () => {
  it("keeps nudging while the server says an autosave is too recent", () => {
    expect(checkpointSettled({ saved: false, reason: "recent" })).toBe(false)
  })

  it("stops once the edits are saved or there is nothing to save", () => {
    expect(checkpointSettled({ saved: true })).toBe(true)
    expect(checkpointSettled({ saved: false, reason: "unchanged" })).toBe(true)
    expect(checkpointSettled({ saved: false, reason: "empty" })).toBe(true)
    expect(checkpointSettled({ saved: false, reason: "too_large" })).toBe(true)
  })

  it("keeps the edits pending on an unexpected response", () => {
    expect(checkpointSettled(null)).toBe(false)
  })
})
