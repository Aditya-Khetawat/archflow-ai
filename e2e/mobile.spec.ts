import { expect, test } from "@playwright/test"
import { createProject, deleteProject } from "./helpers"

test.use({ viewport: { width: 390, height: 844 } })

test.describe("editor on a phone", () => {
  let projectId: string

  test.beforeEach(async ({ page }) => {
    projectId = await createProject(page, "E2E mobile")
    await page.goto(`/editor/${projectId}`)
    await expect(page.locator(".react-flow")).toBeVisible({ timeout: 20_000 }) // room connection
  })

  test.afterEach(async ({ page }) => {
    await deleteProject(page, projectId)
  })

  test("opens on the canvas, with nothing wider than the screen", async ({ page }) => {
    await expect(page.getByText("Projects", { exact: true })).not.toBeInViewport()
    await expect(page.getByRole("complementary", { name: "AI workspace" })).not.toBeInViewport()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(0)
    for (const name of ["Export", "Templates", "History", "Share", "AI"]) {
      await expect(page.getByRole("button", { name, exact: true })).toBeInViewport()
    }
  })

  test("AI and History open as bottom sheets, one at a time", async ({ page }) => {
    const ai = page.getByRole("complementary", { name: "AI workspace" })
    const history = page.getByRole("complementary", { name: "Version history" })

    await page.getByRole("button", { name: "AI", exact: true }).click()
    await expect(ai).toBeInViewport({ ratio: 0.95 })
    const box = (await ai.boundingBox())!
    expect(box.width).toBeGreaterThan(360)
    expect(box.y + box.height).toBeGreaterThan(844 - 70) // anchored to the bottom, above the Liveblocks badge
    await expect(ai.getByRole("textbox", { name: "Describe your system…" })).toBeVisible()
    const send = ai.getByRole("button", { name: "Send" })
    // Measure once the sheet has finished sliding in.
    let last = -1
    await expect
      .poll(async () => {
        const y = (await send.boundingBox())!.y
        const settled = y === last
        last = y
        return settled
      }, { intervals: [150] })
      .toBe(true)
    const sendBox = (await send.boundingBox())!
    // Whatever is on top at the button's centre must belong to the AI panel, not an overlay like the Liveblocks badge.
    const inPanel = await page.evaluate(([x, y]) => Boolean(document.elementFromPoint(x, y)?.closest("[aria-label=\"AI workspace\"]")), [sendBox.x + sendBox.width / 2, sendBox.y + sendBox.height / 2])
    expect(inPanel).toBe(true)

    await page.getByRole("button", { name: "History", exact: true }).click()
    await expect(history).toBeInViewport({ ratio: 0.95 })
    await expect(ai).not.toBeInViewport()

    await history.getByRole("button", { name: "Close version history" }).click()
    await expect(history).not.toBeInViewport()
  })
})
