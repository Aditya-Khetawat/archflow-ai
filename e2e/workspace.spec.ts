import { expect, test } from "@playwright/test"
import { createProject, deleteProject, importTemplate, nodeLabels, openProject } from "./helpers"

const MICROSERVICES = ["API Gateway", "Auth Service", "Order DB", "Order Service", "Payment Service", "User DB", "User Service"]
const CI_CD = ["Build", "Deploy Production", "Deploy Staging", "Integration Tests", "Package", "Source Code", "Test Suite"]

test.describe("workspace", () => {
  let projectId: string

  test.beforeEach(async ({ page }) => {
    projectId = await createProject(page, "E2E workspace")
  })

  test.afterEach(async ({ page }) => {
    await deleteProject(page, projectId)
  })

  test("creating a project from the dialog opens its workspace", async ({ page }) => {
    await page.goto("/editor")
    await page.getByRole("main").getByRole("button", { name: "New Project" }).click()
    await page.getByPlaceholder("Project name").fill("E2E from dialog")
    await page.getByRole("button", { name: "Create Project" }).click()

    await page.waitForURL(/\/editor\/c[a-z0-9]{20,}$/)
    await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible()
    await deleteProject(page, page.url().split("/").pop()!)
  })

  test("importing a template replaces the canvas, and one undo restores it", async ({ page }) => {
    await openProject(page, projectId)

    await importTemplate(page, "Microservices")
    await expect.poll(() => nodeLabels(page)).toEqual(MICROSERVICES)

    await importTemplate(page, "CI/CD Pipeline")
    await expect.poll(() => nodeLabels(page)).toEqual(CI_CD)

    await page.getByRole("button", { name: "Undo" }).click()
    await expect.poll(() => nodeLabels(page)).toEqual(MICROSERVICES)
  })

  test("team chat survives a canvas undo", async ({ page }) => {
    await openProject(page, projectId)
    await importTemplate(page, "Microservices")
    await expect.poll(() => nodeLabels(page)).toEqual(MICROSERVICES)

    await page.getByRole("tab", { name: "Chat" }).click()
    await page.getByRole("textbox", { name: "Message your team…" }).fill("Should payments be async?")
    await page.keyboard.press("Enter")
    const message = page.getByRole("listitem").filter({ hasText: "Should payments be async?" })
    await expect(message).toBeVisible()

    await page.getByRole("button", { name: "Undo" }).click()
    await expect.poll(() => nodeLabels(page)).toEqual([])
    await expect(message).toBeVisible()
  })
})
