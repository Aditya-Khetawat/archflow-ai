import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import SpecMarkdown from "./spec-markdown"

const render = (markdown: string) => renderToStaticMarkup(createElement(SpecMarkdown, { markdown }))

describe("SpecMarkdown", () => {
  // Gemini's specs use GitHub tables (seen in the acceptance audit: they rendered as raw pipes).
  it("renders GitHub-style tables as tables", () => {
    const html = render("| Node | Role |\n| :--- | :--- |\n| API Gateway | Entry point |")
    expect(html).toContain("<table")
    expect(html).toContain("<th")
    expect(html).toContain("API Gateway</td>")
    expect(html).not.toContain(":---")
  })

  it("keeps wide tables scrollable instead of overflowing the dialog", () => {
    expect(render("| a | b |\n|---|---|\n| 1 | 2 |")).toMatch(/<div[^>]*overflow-x-auto[^>]*><table/)
  })

  it("still renders headings, lists and inline code", () => {
    const html = render("# Spec\n\n- one\n- `two`")
    expect(html).toContain("<h1>Spec</h1>")
    expect(html).toContain("<li>one</li>")
    expect(html).toContain("<code>two</code>")
  })
})
