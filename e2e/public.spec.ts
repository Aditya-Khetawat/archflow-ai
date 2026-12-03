import { expect, test } from "./fixtures"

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

// A signed-out (or expired) client must get a JSON 401 it can act on, not an HTML page.
test("signed-out API calls get a JSON 401 instead of an HTML page", async ({ request }) => {
  const calls = [
    request.get("/api/projects"),
    request.post("/api/projects", { data: { name: "x" } }),
    request.delete("/api/projects/cm0000000000000000000000"),
    request.post("/api/ai/design", { data: { prompt: "x", roomId: "cm0000000000000000000000" } }),
    request.get("/api/projects/cm0000000000000000000000/versions"),
  ]
  for (const res of await Promise.all(calls)) {
    expect(res.status(), res.url()).toBe(401)
    expect(res.headers()["content-type"], res.url()).toContain("application/json")
    expect(await res.json()).toEqual({ error: expect.any(String) })
  }
})

test("link previews show a branded image and the app has its own icon", async ({ page, request }) => {
  await page.goto("/")
  const og = await page.locator('meta[property="og:image"]').getAttribute("content")
  expect(og).toMatch(/^https?:\/\/.+\/opengraph-image/)
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image")

  const image = await request.get(new URL(og!).pathname + new URL(og!).search)
  expect(image.status()).toBe(200)
  expect(image.headers()["content-type"]).toContain("image/png")

  const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href")
  expect((await request.get(apple!)).headers()["content-type"]).toContain("image/png")

  const icon = await page.locator('link[rel="icon"]').first().getAttribute("href")
  expect(icon).toMatch(/\/icon/)
  expect((await request.get("/favicon.ico")).status()).toBe(404) // the stock Next.js icon is gone
})
