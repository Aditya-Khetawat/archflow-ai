import { expect, test } from "./fixtures"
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

  // Every page renders per request (CSP nonce), so a project switch must show feedback at once.
  test("switching projects shows the board loader straight away", async ({ page }) => {
    const other = await createProject(page, "E2E other board")
    try {
      await openProject(page, projectId)
      // Hold the other board's server render so the loading state is observable.
      await page.route(`**/editor/${other}**`, async (route) => {
        await new Promise((r) => setTimeout(r, 1500))
        await route.continue()
      })
      await page.getByRole("link", { name: "E2E other board" }).click()
      await expect(page.getByRole("status").filter({ hasText: "Opening your board…" })).toBeVisible()
      await page.waitForURL(`**/editor/${other}`)
      await expect(page.getByRole("button", { name: "rectangle" })).toBeVisible()
    } finally {
      await deleteProject(page, other)
    }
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

  test("the browser tab shows the project name", async ({ page }) => {
    await openProject(page, projectId)
    await expect(page).toHaveTitle("E2E workspace · ArchFlow AI")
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

  test("nothing covers the AI panel's Send button", async ({ page }) => {
    await openProject(page, projectId)
    const ai = page.getByRole("complementary", { name: "AI workspace" })
    await expect(ai).toBeInViewport()
    const send = ai.getByRole("button", { name: "Send" })
    const sendBox = (await send.boundingBox())!
    // Whatever is on top at the button's centre must belong to the AI panel, not an overlay like the Liveblocks badge.
    const inPanel = await page.evaluate(([x, y]) => Boolean(document.elementFromPoint(x, y)?.closest("[aria-label=\"AI workspace\"]")), [sendBox.x + sendBox.width / 2, sendBox.y + sendBox.height / 2])
    expect(inPanel).toBe(true)
  })

  test("opening a project frames the diagram between the side panels", async ({ page }) => {
    await openProject(page, projectId)
    await importTemplate(page, "Microservices")
    await expect.poll(() => nodeLabels(page)).toEqual(MICROSERVICES)

    await page.reload()
    await expect(page.locator(".react-flow__node")).toHaveCount(MICROSERVICES.length)
    const projects = (await page.locator("aside").filter({ hasText: "My Projects" }).boundingBox())!
    const ai = (await page.getByRole("complementary", { name: "AI workspace" }).boundingBox())!
    const [left, right] = [projects.x + projects.width, ai.x]
    await expect
      .poll(() =>
        page.locator(".react-flow__node").evaluateAll(
          (els, [l, r]) => els.every((el) => {
            const box = el.getBoundingClientRect()
            return box.left >= l - 1 && box.right <= r + 1
          }),
          [left, right]
        )
      )
      .toBe(true)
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
