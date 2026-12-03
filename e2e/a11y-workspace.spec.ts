import { expect, test } from "./fixtures"
import { a11yViolations } from "./a11y"
import { createProject, deleteProject, importTemplate, openProject } from "./helpers"

test.describe("accessibility (workspace)", () => {
  let projectId: string

  test.beforeEach(async ({ page }) => {
    projectId = await createProject(page, "E2E a11y")
    await openProject(page, projectId)
    await importTemplate(page, "Microservices")
  })

  test.afterEach(async ({ page }) => {
    await deleteProject(page, projectId)
  })

  test("editor with the AI workspace open", async ({ page }) => {
    expect(await a11yViolations(page)).toEqual([])
  })

  test("version history, share and templates", async ({ page }) => {
    await page.getByRole("button", { name: "History", exact: true }).click()
    await expect(page.getByRole("complementary", { name: "Version history" })).toBeInViewport()
    expect(await a11yViolations(page, '[aria-label="Version history"]')).toEqual([])

    await page.getByRole("button", { name: "Share", exact: true }).click()
    await expect(page.getByRole("dialog")).toBeVisible()
    expect(await a11yViolations(page, '[role="dialog"]')).toEqual([])
    await page.keyboard.press("Escape")

    await page.getByRole("button", { name: "Templates", exact: true }).click()
    await expect(page.getByRole("dialog")).toBeVisible()
    expect(await a11yViolations(page, '[role="dialog"]')).toEqual([])
  })
})

test.describe("accessibility (other signed-in pages)", () => {
  test("editor home, page not found and the board loader", async ({ page }) => {
    await page.goto("/editor")
    await expect(page.getByRole("main")).toBeVisible()
    expect(await a11yViolations(page)).toEqual([])

    await page.goto("/this-route-does-not-exist")
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    expect(await a11yViolations(page)).toEqual([])

    const first = await createProject(page, "E2E a11y loader")
    const second = await createProject(page, "E2E a11y loader two")
    try {
      await openProject(page, first)
      // Hold the second board so its loading state stays on screen long enough to check.
      await page.route(`**/editor/${second}**`, async (route) => {
        await new Promise((r) => setTimeout(r, 2500))
        await route.continue()
      })
      await page.getByRole("link", { name: "E2E a11y loader two" }).click()
      await expect(page.getByRole("status").filter({ hasText: "Opening your board…" })).toBeVisible()
      // Scoped to the loader: mid-navigation the document briefly has no <title> while
      // the next page streams its metadata, which is Next.js behaviour, not the loader.
      expect(await a11yViolations(page, '[role="status"]')).toEqual([])
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" })
      await deleteProject(page, first)
      await deleteProject(page, second)
    }
  })
})
