import { expect, test } from "@playwright/test"
import { createProject, deleteProject, importTemplate, nodeLabels, openProject } from "./helpers"

const MICROSERVICES = ["API Gateway", "Auth Service", "Order DB", "Order Service", "Payment Service", "User DB", "User Service"]
const CI_CD = ["Build", "Deploy Production", "Deploy Staging", "Integration Tests", "Package", "Source Code", "Test Suite"]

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

    await page.getByRole("button", { name: "Undo" }).click()
    await expect.poll(() => nodeLabels(page)).toEqual(CI_CD)
  })

  test("the autosave endpoint answers editors", async ({ page }) => {
    await openProject(page, projectId)
    const res = await page.request.post(`/api/projects/${projectId}/versions/checkpoint`)
    expect(res.status()).toBe(200)
    expect(await res.json()).toEqual({ saved: false, reason: "empty" })
  })
})
