import { chromium, type FullConfig } from "@playwright/test"
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright"
import { AUTH_STATE } from "../playwright.config"

// Clerk test addresses (+clerk_test) accept this fixed code and never send email.
const CLERK_TEST_CODE = "424242"

type ClerkWindow = Window & {
  Clerk?: {
    loaded?: boolean
    client: {
      signIn: {
        create(params: { identifier: string; password: string }): Promise<SignInAttempt>
      }
    }
    setActive(params: { session: string | null }): Promise<void>
  }
}
type SignInAttempt = {
  status: string
  createdSessionId: string | null
  prepareSecondFactor(params: { strategy: "email_code" }): Promise<SignInAttempt>
  attemptSecondFactor(params: { strategy: "email_code"; code: string }): Promise<SignInAttempt>
}

/** Signs the E2E test user in once and saves the session for the signed-in tests. */
export default async function globalSetup(config: FullConfig) {
  await clerkSetup()

  const email = process.env.E2E_CLERK_USER_EMAIL
  const password = process.env.E2E_CLERK_USER_PASSWORD
  if (!email || !password) {
    throw new Error("Set E2E_CLERK_USER_EMAIL and E2E_CLERK_USER_PASSWORD in .env.local (see README).")
  }

  const baseURL = config.projects[0].use.baseURL!
  const browser = await chromium.launch()
  const page = await browser.newPage({ baseURL })
  await setupClerkTestingToken({ page })
  await page.goto("/sign-in")
  await page.waitForFunction(() => (window as ClerkWindow).Clerk?.loaded === true, null, { timeout: 60_000 })

  // Done in the page with Clerk's client so the new-device check ("needs_client_trust")
  // can be completed; @clerk/testing's signIn helper stops silently at that step.
  const status = await page.evaluate(
    async ({ identifier, password, code }) => {
      const clerk = (window as ClerkWindow).Clerk!
      let attempt = await clerk.client.signIn.create({ identifier, password })
      if (attempt.status === "needs_client_trust" || attempt.status === "needs_second_factor") {
        await attempt.prepareSecondFactor({ strategy: "email_code" })
        attempt = await attempt.attemptSecondFactor({ strategy: "email_code", code })
      }
      if (attempt.status === "complete") await clerk.setActive({ session: attempt.createdSessionId })
      return attempt.status
    },
    { identifier: email, password, code: CLERK_TEST_CODE }
  )
  if (status !== "complete") throw new Error(`E2E sign-in did not complete (status: ${status})`)

  await page.goto("/editor")
  await page.waitForURL("**/editor")
  await page.context().storageState({ path: AUTH_STATE })
  await browser.close()
}
