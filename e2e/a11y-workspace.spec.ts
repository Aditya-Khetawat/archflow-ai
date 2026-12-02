import { expect, test } from "@playwright/test"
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
