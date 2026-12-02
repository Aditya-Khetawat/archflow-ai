import pg from "pg"
import { expect, test } from "@playwright/test"
import { createProjectRoom } from "../lib/room-storage"
import { getLiveblocks } from "../lib/liveblocks"
import { createProject, deleteProject } from "./helpers"

/** A project owned by someone else, shared with the E2E user as a viewer. Written straight to the database. */
async function sharedAsViewer() {
  const id = `e2eviewer${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL })
  await db.connect()
  try {
    await db.query(`INSERT INTO "Project" (id, "ownerId", name, "updatedAt") VALUES ($1, 'user_e2e_other_owner', 'E2E viewer project', now())`, [id])
    await db.query(`INSERT INTO "ProjectCollaborator" (id, "projectId", email, role) VALUES ($1, $2, $3, 'VIEWER')`, [
      `${id}c`,
      id,
      process.env.E2E_CLERK_USER_EMAIL!.toLowerCase(),
    ])
  } finally {
    await db.end()
  }
  await createProjectRoom(id)
  return id
}

async function removeProject(id: string) {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL })
  await db.connect()
  await db.query(`DELETE FROM "Project" WHERE id = $1`, [id]).finally(() => db.end())
  await getLiveblocks().deleteRoom(id).catch(() => {})
}

test.describe("viewer access", () => {
  let projectId: string

  test.beforeEach(async () => {
    projectId = await sharedAsViewer()
  })

  test.afterEach(async () => {
    await removeProject(projectId)
  })

  test("a viewer sees the project but can't change it", async ({ page }) => {
    await page.goto(`/editor/${projectId}`)
    await expect(page.getByText("View only", { exact: true })).toBeVisible()
    await expect(page.locator(".react-flow")).toBeVisible()

    await expect(page.getByRole("button", { name: "Templates" })).toHaveCount(0)
    await expect(page.getByRole("button", { name: "rectangle" })).toHaveCount(0)
    await expect(page.getByRole("button", { name: "Export", exact: true })).toBeVisible()

    const ai = page.getByRole("complementary", { name: "AI workspace" })
    await expect(ai.getByText("You have view-only access to this project.").first()).toBeVisible()
    await expect(ai.getByRole("textbox")).toHaveCount(0)

    await page.getByRole("button", { name: "History", exact: true }).click()
    const history = page.getByRole("complementary", { name: "Version history" })
    await expect(history.getByRole("button", { name: "Save version" })).toHaveCount(0)

    const save = await page.request.post(`/api/projects/${projectId}/versions`, { data: { label: "x" } })
    expect(save.status()).toBe(403)
    const ai403 = await page.request.post("/api/ai/design", { data: { prompt: "add a cache", roomId: projectId } })
    expect(ai403.status()).toBe(403)
  })
})

test.describe("managing roles", () => {
  let projectId: string

  test.beforeEach(async ({ page }) => {
    projectId = await createProject(page, "E2E roles")
  })

  test.afterEach(async ({ page }) => {
    await deleteProject(page, projectId)
  })

  test("the owner invites a viewer and can promote them to editor", async ({ page }) => {
    await page.goto(`/editor/${projectId}`)
    await page.getByRole("button", { name: "Share" }).click()
    const dialog = page.getByRole("dialog")

    await dialog.getByPlaceholder("teammate@company.com").fill("viewer.e2e@example.com")
    await dialog.getByRole("combobox", { name: "Invite as" }).selectOption("viewer")
    await dialog.getByRole("button", { name: "Invite" }).click()

    await expect(page.getByText("Invited viewer.e2e@example.com as a viewer")).toBeVisible()
    const role = dialog.getByRole("combobox", { name: "Role for viewer.e2e@example.com" })
    await expect(role).toHaveValue("viewer")
    await role.selectOption("editor")
    await expect(role).toHaveValue("editor")
    await expect(page.getByText("viewer.e2e@example.com can now edit")).toBeVisible()

    await page.reload()
    await page.getByRole("button", { name: "Share" }).click()
    await expect(page.getByRole("dialog").getByRole("combobox", { name: "Role for viewer.e2e@example.com" })).toHaveValue("editor")
  })
})
