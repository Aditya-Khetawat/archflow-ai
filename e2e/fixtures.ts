import { test as base, expect } from "@playwright/test"

/**
 * Every E2E test fails if the page reports a Content Security Policy violation, so
 * the policy is exercised by all real flows (sign-in, realtime, AI runs, export).
 */
export const test = base.extend<{ cspGuard: void }>({
  cspGuard: [
    async ({ page }, use) => {
      const violations: string[] = []
      page.on("console", (message) => {
        if (message.type() === "error" && /Content Security Policy/i.test(message.text())) violations.push(message.text())
      })
      await use()
      expect(violations, "Content Security Policy violations").toEqual([])
    },
    { auto: true },
  ],
})

export { expect }
