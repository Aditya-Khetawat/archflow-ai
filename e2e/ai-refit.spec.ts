import { expect, test } from "@playwright/test"
import { runDesignAgent, type DesignAgentDeps } from "../trigger/design-agent"
import { getLiveblocks } from "../lib/liveblocks"
import { createProject, deleteProject, openProject } from "./helpers"

type Plan = Awaited<ReturnType<DesignAgentDeps["generate"]>>

// A scripted plan stands in for Gemini; everything else (storage writes, snapshot,
// reply message, broadcasts) is the real agent against the real Liveblocks room.
const node = (id: string, label: string, shape = "rectangle") => ({
  toolName: "addNode",
  input: { id, label, shape, colorIndex: 1, x: 0, y: 0 },
})
const edge = (id: string, source: string, target: string) => ({ toolName: "addEdge", input: { id, source, target } })
const plan = [
  node("client", "Web Client", "circle"),
  node("gateway", "API Gateway"),
  node("shorten", "Shortening Service"),
  node("redirect", "Redirect Service"),
  node("redis", "Redis Cache", "cylinder"),
  node("db", "PostgreSQL", "cylinder"),
  edge("e1", "client", "gateway"),
  edge("e2", "gateway", "shorten"),
  edge("e3", "gateway", "redirect"),
  edge("e4", "redirect", "redis"),
  edge("e5", "shorten", "db"),
  { toolName: "finalizeDesign", input: { summary: "Scripted design for the re-fit test." } },
] as Plan

test("after an AI change lands, every node is framed between the side panels", async ({ page }) => {
  const projectId = await createProject(page, "E2E AI refit")
  try {
    await openProject(page, projectId)

    await runDesignAgent(
      { prompt: "scripted", roomId: projectId, userId: "e2e" },
      { liveblocks: getLiveblocks() as unknown as DesignAgentDeps["liveblocks"], generate: async () => plan }
    )
    await expect(page.locator(".react-flow__node")).toHaveCount(6)

    const projectsPanel = (await page.locator("aside").filter({ hasText: "My Projects" }).boundingBox())!
    const aiPanel = (await page.getByRole("complementary", { name: "AI workspace" }).boundingBox())!
    const left = projectsPanel.x + projectsPanel.width
    const right = aiPanel.x

    await expect
      .poll(
        () =>
          page.locator(".react-flow__node").evaluateAll(
            (els, [l, r]) => els.every((el) => {
              const box = el.getBoundingClientRect()
              return box.left >= l - 1 && box.right <= r + 1
            }),
            [left, right]
          ),
        { message: "all nodes should sit between the projects panel and the AI panel" }
      )
      .toBe(true)
  } finally {
    await deleteProject(page, projectId)
  }
})
