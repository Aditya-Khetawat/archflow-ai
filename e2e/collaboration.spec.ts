import { expect, test } from "@playwright/test"
import { AUTH_STATE } from "../playwright.config"
import { createProject, deleteProject, importTemplate, nodeLabels, openProject } from "./helpers"

test("two collaborators see each other's edits in real time", async ({ browser }) => {
  // Two full browser sessions: give it room when the whole suite runs in parallel.
  test.slow()
  const alice = await (await browser.newContext({ storageState: AUTH_STATE })).newPage()
  const bob = await (await browser.newContext({ storageState: AUTH_STATE })).newPage()
  const projectId = await createProject(alice, "E2E collaboration")

  try {
    await openProject(alice, projectId)
    await openProject(bob, projectId)

    await importTemplate(alice, "Event-Driven System")
    await expect.poll(() => nodeLabels(bob)).toContain("Message Broker")

    await bob.getByRole("tab", { name: "Chat" }).click()
    await bob.getByRole("textbox", { name: "Message your team…" }).fill("Looks good to me")
    await bob.keyboard.press("Enter")

    await alice.getByRole("tab", { name: "Chat" }).click()
    await expect(alice.getByRole("listitem").filter({ hasText: "Looks good to me" })).toBeVisible()
  } finally {
    await deleteProject(alice, projectId)
    await alice.context().close()
    await bob.context().close()
  }
})
