import { expect, test } from "@playwright/test"
import { a11yViolations } from "./a11y"

test.describe("accessibility (signed out)", () => {
  test("landing page", async ({ page }) => {
    await page.goto("/")
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    expect(await a11yViolations(page)).toEqual([])
  })

  test("public demo", async ({ page }) => {
    test.skip(!process.env.DEMO_PROJECT_ID, "DEMO_PROJECT_ID is not configured")
    await page.goto("/demo")
    await expect(page.locator(".react-flow__node").first()).toBeVisible()
    expect(await a11yViolations(page)).toEqual([])
  })
})
