import AxeBuilder from "@axe-core/playwright"
import type { Page } from "@playwright/test"

/**
 * Serious or critical WCAG 2.x A/AA violations on the page (or inside `include`),
 * summarised one per line so a failing test says exactly what to fix.
 */
export async function a11yViolations(page: Page, include?: string) {
  let builder = new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
  if (include) builder = builder.include(include)
  // Third-party branding we don't control: the Liveblocks badge, and Clerk's "Secured by
  // Clerk · Development mode" row (a dev-instance stripe in the warning colour). `.cl-footerItem`
  // is Clerk's stable class for it; the hashed `cl-internal-*` names change between releases.
  builder = builder.exclude("[data-liveblocks-badge], #liveblocks-badge, .cl-footerItem")
  const { violations } = await builder.analyze()
  return violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id}: ${v.help} (${v.nodes.length}) → ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`)
}
