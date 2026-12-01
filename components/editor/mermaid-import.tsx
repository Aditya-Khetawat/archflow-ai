"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { parseMermaid } from "@/lib/diagram-io/mermaid"
import type { CanvasTemplate } from "@/components/editor/starter-templates"

const PLACEHOLDER = `flowchart LR
  web[Web App] -->|HTTPS| api(API)
  api --> db[(Postgres)]`

/** Paste a Mermaid flowchart to replace the canvas with it (laid out automatically). */
export function MermaidImport({ onImport }: { onImport: (diagram: CanvasTemplate) => void }) {
  const [text, setText] = useState("")
  const [error, setError] = useState<string | null>(null)

  function submit() {
    const result = parseMermaid(text)
    if (!result.ok) return setError(result.error)
    setError(null)
    setText("")
    onImport({ id: "mermaid-import", name: "Mermaid import", description: "", nodes: result.nodes, edges: result.edges })
  }

  return (
    <section className="mt-8 rounded-2xl border border-border-default bg-bg-elevated p-5">
      <p className="text-base font-semibold text-text-primary">Paste a Mermaid flowchart</p>
      <p className="mt-1.5 text-sm text-text-muted">
        Shapes, labels, links and <code className="font-mono text-xs">style</code> colours come across; ArchFlow lays it out.
        Subgraphs are flattened.
      </p>
      <Textarea
        aria-label="Mermaid diagram"
        placeholder={PLACEHOLDER}
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setError(null)
        }}
        spellCheck={false}
        className="mt-4 min-h-32 font-mono text-xs"
      />
      {error ? (
        <p role="alert" className="mt-3 rounded-lg border border-state-error/30 bg-state-error/10 px-3 py-2 text-xs text-state-error">
          {error}
        </p>
      ) : null}
      <div className="mt-4 flex justify-end">
        <Button size="sm" onClick={submit} disabled={!text.trim()}>
          Import diagram
        </Button>
      </div>
    </section>
  )
}
