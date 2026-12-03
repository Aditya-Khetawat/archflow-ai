import { expect, test } from "./fixtures"

/** The policy every page is served with: per-request nonce, no host-based script loading. */
function directives(header: string | undefined) {
  const map = new Map<string, string[]>()
  for (const part of (header ?? "").split(";")) {
    const [name, ...values] = part.trim().split(/\s+/)
    if (name) map.set(name, values)
  }
  return map
}

test.describe("content security policy", () => {
  for (const path of ["/", "/demo", "/sign-in"]) {
    test(`${path} only runs scripts carrying this request's nonce`, async ({ page }) => {
      const response = await page.goto(path)
      const csp = directives(response?.headers()["content-security-policy"])
      const scripts = csp.get("script-src") ?? []
      expect(scripts).toContain("'strict-dynamic'")
      const nonce = scripts.find((v) => v.startsWith("'nonce-"))
      expect(nonce, "script-src has a nonce").toBeTruthy()
      expect(csp.get("object-src")).toEqual(["'none'"])
      expect(csp.get("base-uri")).toEqual(["'self'"])
      expect(csp.get("frame-ancestors")).toEqual(["'none'"])

      // Every script tag the server rendered carries that nonce. (Scripts that those
      // load later, like the dev hot-reload client, are allowed by 'strict-dynamic'.)
      const value = nonce!.slice("'nonce-".length, -1)
      const tags = (await response!.text()).match(/<script\b[^>]*>/g) ?? []
      expect(tags.length).toBeGreaterThan(0)
      expect(tags.filter((tag) => !tag.includes(`nonce="${value}"`))).toEqual([])
    })
  }

  test("a fresh nonce is issued for every request", async ({ request }) => {
    const nonceOf = async () =>
      /'nonce-([^']+)'/.exec((await request.get("/")).headers()["content-security-policy"] ?? "")?.[1]
    const [a, b] = [await nonceOf(), await nonceOf()]
    expect(a).toBeTruthy()
    expect(a).not.toBe(b)
  })

  test("pages render without CSP violations", async ({ page }) => {
    await page.goto("/")
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    await page.goto("/sign-in")
    await expect(page.getByRole("textbox", { name: /email/i })).toBeVisible({ timeout: 20_000 })
    await page.goto("/demo")
    await expect(page.locator(".react-flow__node").first()).toBeVisible({ timeout: 20_000 })
  })
})
