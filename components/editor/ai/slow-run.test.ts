import { describe, expect, it } from "vitest"
import { slowRunNoticeVisible, CLOCK_SKEW_MS } from "./slow-run"

describe("slowRunNoticeVisible", () => {
  const started = 1_000_000

  it("shows while no reply has arrived since the slow run started", () => {
    expect(slowRunNoticeVisible(started, 0)).toBe(true)
    expect(slowRunNoticeVisible(started, started - CLOCK_SKEW_MS - 1)).toBe(true)
  })

  it("hides once the agent replies, even long after the UI stopped waiting", () => {
    expect(slowRunNoticeVisible(started, started + 150_000)).toBe(false)
  })

  it("tolerates the server clock running a little behind the browser", () => {
    expect(slowRunNoticeVisible(started, started - 5_000)).toBe(false)
  })

  it("never shows without a slow run", () => {
    expect(slowRunNoticeVisible(null, 0)).toBe(false)
  })
})
