import { readFile } from "node:fs/promises"
import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"
import { createProject, deleteProject, importTemplate, nodeLabels, openProject } from "./helpers"

const MICROSERVICES = ["API Gateway", "Auth Service", "Order DB", "Order Service", "Payment Service", "User DB", "User Service"]

async function download(page: Page, item: string) {
  await page.getByRole("button", { name: "Export", exact: true }).click()
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("menuitem", { name: item }).click()])
  return { name: file.suggestedFilename(), body: await readFile((await file.path())!) }
}

async function importMermaid(page: Page, text: string) {
  await page.getByRole("button", { name: "Templates" }).click()
  await page.getByRole("textbox", { name: "Mermaid diagram" }).fill(text)
  await page.getByRole("button", { name: "Import diagram" }).click()
}

test.describe("export and import", () => {
  let projectId: string

  test.beforeEach(async ({ page }) => {
    projectId = await createProject(page, "E2E Export")
    await openProject(page, projectId)
    await importTemplate(page, "Microservices")
    await expect.poll(() => nodeLabels(page)).toEqual(MICROSERVICES)
  })

  test.afterEach(async ({ page }) => {
    await deleteProject(page, projectId)
  })

  test("downloads the diagram as SVG, PNG and Mermaid", async ({ page }) => {
    const svg = await download(page, "Download SVG")
    expect(svg.name).toBe("e2e-export.svg")
    expect(svg.body.toString()).toMatch(/^<svg[\s\S]*API Gateway[\s\S]*<\/svg>$/)

    const png = await download(page, "Download PNG")
    expect(png.name).toBe("e2e-export.png")
    expect(png.body.subarray(1, 4).toString()).toBe("PNG")
    expect(png.body.length).toBeGreaterThan(5_000)

    const mmd = await download(page, "Download Mermaid")
    expect(mmd.name).toBe("e2e-export.mmd")
    expect(mmd.body.toString()).toMatch(/^flowchart LR/)
    expect(mmd.body.toString()).toContain('"API Gateway"')
  })

  test("copying the Mermaid confirms it with a toast", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    await page.getByRole("button", { name: "Export", exact: true }).click()
    await page.getByRole("menuitem", { name: "Copy Mermaid" }).click()
    await expect(page.getByText("Mermaid copied to clipboard")).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^flowchart LR/)
  })

  test("a pasted Mermaid flowchart replaces the canvas in one undoable step", async ({ page }) => {
    await importMermaid(page, "flowchart LR\n  web[Web App] -->|HTTPS| api(API)\n  api --> db[(Postgres)]")
    await expect.poll(() => nodeLabels(page)).toEqual(["API", "Postgres", "Web App"])
    await expect(page.locator(".react-flow__edge")).toHaveCount(2)

    await page.keyboard.press("ControlOrMeta+z")
    await expect.poll(() => nodeLabels(page)).toEqual(MICROSERVICES)
  })

  test("unreadable Mermaid explains the problem and leaves the canvas alone", async ({ page }) => {
    await importMermaid(page, "flowchart LR\n  a --> b\n  ??? nope")
    await expect(page.getByRole("alert")).toContainText("Line 3")
    await expect(page.getByRole("dialog")).toBeVisible()
    expect(await nodeLabels(page)).toEqual(MICROSERVICES)
  })

  test("an exported Mermaid file imports back to the same diagram", async ({ page }) => {
    const mmd = await download(page, "Download Mermaid")
    await importTemplate(page, "CI/CD Pipeline")
    await importMermaid(page, mmd.body.toString())
    await expect.poll(() => nodeLabels(page)).toEqual(MICROSERVICES)
  })
})
