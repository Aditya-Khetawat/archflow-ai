import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"
import { runDesignAgent, type DesignAgentDeps } from "../trigger/design-agent"
import { getLiveblocks } from "../lib/liveblocks"
import { createProject, deleteProject, importTemplate, nodeLabels, openProject } from "./helpers"

type Plan = Awaited<ReturnType<DesignAgentDeps["generate"]>>

const MICROSERVICES = ["API Gateway", "Auth Service", "Order DB", "Order Service", "Payment Service", "User DB", "User Service"]
const AFTER = ["API Gateway", "Identity Service", "Order DB", "Order Service", "Redis Cache", "User DB", "User Service"]

// A scripted plan stands in for Gemini; everything else is the real agent and room.
const plan = [
  { toolName: "addNode", input: { id: "cache", label: "Redis Cache", shape: "cylinder", colorIndex: 7, x: 800, y: 0 } },
  { toolName: "addEdge", input: { id: "e-cache", source: "ms-gw", target: "cache", label: "reads" } },
  { toolName: "updateNodeData", input: { id: "ms-auth", label: "Identity Service" } },
  { toolName: "deleteNode", input: { id: "ms-pay" } },
  { toolName: "finalizeDesign", input: { summary: "Added a cache, renamed auth and dropped payments." } },
] as Plan

const ghosts = (page: Page, kind: "add" | "change" | "remove") => page.locator(`.react-flow__node.ai-${kind}`)

test.describe("AI change preview", () => {
  let projectId: string

  test.beforeEach(async ({ page }) => {
    projectId = await createProject(page, "E2E AI preview")
    await openProject(page, projectId)
    await importTemplate(page, "Microservices")
    await expect.poll(() => nodeLabels(page)).toEqual(MICROSERVICES)
    await runDesignAgent(
      { prompt: "add a cache", roomId: projectId, userId: "e2e" },
      { liveblocks: getLiveblocks() as unknown as DesignAgentDeps["liveblocks"], generate: async () => plan }
    )
  })

  test.afterEach(async ({ page }) => {
    await deleteProject(page, projectId)
  })

  test("shows the proposed changes on the canvas without applying them", async ({ page }) => {
    await expect(ghosts(page, "add")).toHaveText(["Redis Cache"])
    await expect(ghosts(page, "change")).toHaveText(["Identity Service"])
    await expect(ghosts(page, "remove")).toHaveText(["Payment Service"])
    await expect(page.locator(".react-flow__edge.ai-add")).toHaveCount(1)

    // Ghosts are not part of the canvas: reload without the proposal's styling still shows the old data.
    const flow = (await getLiveblocks().getStorageDocument(projectId, "json")) as { flow: { nodes: Record<string, unknown> } }
    expect(Object.keys(flow.flow.nodes)).not.toContain("cache")
  })

  test("Apply makes the changes real in one undoable step and saves a version first", async ({ page }) => {
    const panel = page.getByRole("complementary", { name: "AI workspace" })
    await panel.getByRole("button", { name: "Apply changes" }).click()

    await expect(page.locator(".react-flow__node.ai-add, .react-flow__node.ai-change, .react-flow__node.ai-remove")).toHaveCount(0)
    await expect.poll(() => nodeLabels(page)).toEqual(AFTER)
    await expect(page.getByText("AI changes applied")).toBeVisible()

    const versions = (await (await page.request.get(`/api/projects/${projectId}/versions`)).json()) as {
      versions: { kind: string; label: string }[]
    }
    expect(versions.versions).toContainEqual(expect.objectContaining({ kind: "AI", label: "add a cache" }))

    await page.keyboard.press("ControlOrMeta+z")
    await expect(ghosts(page, "add")).toHaveText(["Redis Cache"])
    await expect(panel.getByRole("button", { name: "Apply changes" })).toBeVisible()
  })

  test("Discard drops the proposal and leaves the canvas as it was", async ({ page }) => {
    const panel = page.getByRole("complementary", { name: "AI workspace" })
    await panel.getByRole("button", { name: "Discard" }).click()
    await expect(page.getByText("Proposal discarded")).toBeVisible()

    await expect(page.locator(".react-flow__node.ai-add, .react-flow__node.ai-change, .react-flow__node.ai-remove")).toHaveCount(0)
    await expect.poll(() => nodeLabels(page)).toEqual(MICROSERVICES)
    await expect(panel.getByRole("button", { name: "Apply changes" })).toHaveCount(0)
  })
})
