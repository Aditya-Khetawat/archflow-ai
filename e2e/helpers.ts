import { expect, type Page } from "@playwright/test"

/**
 * Clerk's session cookie is short-lived and refreshed by Clerk's script in the page,
 * so API calls go through a page that has loaded the app rather than a bare request context.
 */
async function freshSession(page: Page) {
  if (!page.url().startsWith("http")) await page.goto("/editor")
  await page.waitForFunction(() => (window as { Clerk?: { session?: unknown } }).Clerk?.session != null)
}

/** Creates a throwaway project through the API and returns its id. */
export async function createProject(page: Page, name: string) {
  await freshSession(page)
  const res = await page.request.post("/api/projects", { data: { name } })
  expect(res.status()).toBe(201)
  const { project } = (await res.json()) as { project: { id: string } }
  return project.id
}

export async function deleteProject(page: Page, id: string) {
  await freshSession(page)
  await page.request.delete(`/api/projects/${id}`)
}

export async function openProject(page: Page, id: string) {
  await page.goto(`/editor/${id}`)
  // The shape toolbar only renders once the realtime room has connected.
  await expect(page.getByRole("button", { name: "rectangle" })).toBeVisible()
}

export async function importTemplate(page: Page, name: string) {
  await page.getByRole("button", { name: "Templates" }).click()
  await page.getByRole("button", { name: `Import ${name} template` }).click()
  // Wait for the dialog's exit animation; its backdrop blocks clicks until it's removed.
  await expect(page.locator('[data-slot="dialog-overlay"]'), "template dialog backdrop should close").toHaveCount(0)
}

export async function nodeLabels(page: Page) {
  return (await page.locator(".react-flow__node").allInnerTexts()).map((t) => t.trim()).sort()
}
