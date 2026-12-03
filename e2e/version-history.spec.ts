import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"
import { createProject, deleteProject, importTemplate, nodeLabels, openProject } from "./helpers"

const MICROSERVICES = ["API Gateway", "Auth Service", "Order DB", "Order Service", "Payment Service", "User DB", "User Service"]
const CI_CD = ["Build", "Deploy Production", "Deploy Staging", "Integration Tests", "Package", "Source Code", "Test Suite"]

const isVersionDetail = (url: URL) => /\/versions\/(?!checkpoint$)[^/]+$/.test(url.pathname)
const isVersionList = (url: URL) => url.pathname.endsWith("/versions")

/** Opens the project with the Microservices template and a saved "Baseline" version. */
async function withBaseline(page: Page, projectId: string) {
  await openProject(page, projectId)
  await importTemplate(page, "Microservices")
  await expect.poll(() => nodeLabels(page)).toEqual(MICROSERVICES)
  const history = page.getByRole("complementary", { name: "Version history" })
  await page.getByRole("button", { name: "History", exact: true }).click()
  await history.getByRole("textbox", { name: "Version name" }).fill("Baseline")
  await history.getByRole("button", { name: "Save version" }).click()
  await expect(history.getByRole("status")).toHaveText("Version saved")
  return history
}

test.describe("version history", () => {
  let projectId: string

  test.beforeEach(async ({ page }) => {
    projectId = await createProject(page, "E2E versions")
  })

  test.afterEach(async ({ page }) => {
    await deleteProject(page, projectId)
  })

  test("a saved version can be restored, and the restore can be undone", async ({ page }) => {
    await openProject(page, projectId)
    await importTemplate(page, "Microservices")
    await expect.poll(() => nodeLabels(page)).toEqual(MICROSERVICES)

    const history = page.getByRole("complementary", { name: "Version history" })
    await page.getByRole("button", { name: "History", exact: true }).click()
    await history.getByRole("textbox", { name: "Version name" }).fill("Baseline")
    await history.getByRole("button", { name: "Save version" }).click()
    await expect(history.getByRole("status")).toHaveText("Version saved")
    const baseline = history.getByRole("button", { name: /^Baseline/ })
    await expect(baseline).toBeVisible()

    await importTemplate(page, "CI/CD Pipeline")
    await expect.poll(() => nodeLabels(page)).toEqual(CI_CD)

    await baseline.click()
    await history.getByRole("button", { name: "Restore this version" }).click()
    await history.getByRole("button", { name: "Restore", exact: true }).click()

    await expect.poll(() => nodeLabels(page)).toEqual(MICROSERVICES)
    await expect(history.getByRole("button", { name: /^Before restoring Baseline/ })).toBeVisible()

    await page.keyboard.press("ControlOrMeta+z")
    await expect.poll(() => nodeLabels(page)).toEqual(CI_CD)
  })

  test("a version that fails to load says so instead of looking empty", async ({ page }) => {
    const history = await withBaseline(page, projectId)
    await page.route(isVersionDetail, (route) =>
      route.request().method() === "GET" ? route.fulfill({ status: 500, body: "{}" }) : route.fallback()
    )

    await history.getByRole("button", { name: /^Baseline/ }).click()

    await expect(history.getByRole("alert")).toHaveText("Couldn't load this version.")
    await expect(history.getByText("Empty canvas")).toHaveCount(0)
    await expect(history.getByRole("button", { name: "Restore this version" })).toHaveCount(0)
  })

  test("a failed restore leaves the canvas alone and can be retried", async ({ page }) => {
    const history = await withBaseline(page, projectId)
    await importTemplate(page, "CI/CD Pipeline")
    await expect.poll(() => nodeLabels(page)).toEqual(CI_CD)
    await page.route("**/restore", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<html>bad gateway" }))

    await history.getByRole("button", { name: /^Baseline/ }).click()
    await history.getByRole("button", { name: "Restore this version" }).click()
    await history.getByRole("button", { name: "Restore", exact: true }).click()

    await expect(history.getByRole("alert")).toHaveText("Couldn't restore this version.")
    await expect(history.getByRole("button", { name: "Restore", exact: true })).toBeEnabled()
    expect(await nodeLabels(page)).toEqual(CI_CD)
  })

  test("a failed list refresh doesn't hide that the restore worked", async ({ page }) => {
    const history = await withBaseline(page, projectId)
    await importTemplate(page, "CI/CD Pipeline")
    await page.route(isVersionList, (route) =>
      route.request().method() === "GET" ? route.fulfill({ status: 500, body: "{}" }) : route.fallback()
    )

    await history.getByRole("button", { name: /^Baseline/ }).click()
    await history.getByRole("button", { name: "Restore this version" }).click()
    await history.getByRole("button", { name: "Restore", exact: true }).click()

    await expect.poll(() => nodeLabels(page)).toEqual(MICROSERVICES)
    await expect(history.getByRole("status")).toContainText("Version restored")
    await expect(history.getByRole("alert")).toHaveText("Couldn't load version history.")
  })

  test("the version list shows placeholders while it loads", async ({ page }) => {
    await openProject(page, projectId)
    await page.route(isVersionList, async (route) => {
      if (route.request().method() !== "GET") return route.fallback()
      await new Promise((r) => setTimeout(r, 1_500))
      await route.fallback()
    })
    await page.getByRole("button", { name: "History", exact: true }).click()
    const history = page.getByRole("complementary", { name: "Version history" })
    await expect(history.locator('[data-slot="skeleton"]').first()).toBeVisible()
    await expect(history.getByText("No versions yet.", { exact: false })).toBeVisible()
    await expect(history.locator('[data-slot="skeleton"]')).toHaveCount(0)
  })

  test("the autosave endpoint answers editors", async ({ page }) => {
    await openProject(page, projectId)
    const res = await page.request.post(`/api/projects/${projectId}/versions/checkpoint`)
    expect(res.status()).toBe(200)
    expect(await res.json()).toEqual({ saved: false, reason: "empty" })
  })
})
