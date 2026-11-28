import { expect, test } from "@playwright/test"

test("landing page explains the product to signed-out visitors", async ({ page }) => {
  await page.goto("/")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Design system architecture by describing it.")
  await expect(page.getByRole("link", { name: "Start a project" }).first()).toBeVisible()
})

test("public demo shows a read-only canvas without an account", async ({ page }) => {
  test.skip(!process.env.DEMO_PROJECT_ID, "DEMO_PROJECT_ID is not configured")

  await page.goto("/demo")
  await expect(page.getByText("Read-only demo")).toBeVisible()
  await expect(page.locator(".react-flow__node").first()).toBeVisible()
  // No editing affordances for visitors.
  await expect(page.getByRole("button", { name: "rectangle" })).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0)
})

test("private projects stay private to signed-out visitors", async ({ request }) => {
  const res = await request.post("/api/liveblocks-auth", { data: { room: "some-private-project" } })
  expect(res.status()).toBe(401)
})
