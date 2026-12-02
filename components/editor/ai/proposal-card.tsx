"use client"

import { useState } from "react"
import { useMutation, useStorage } from "@liveblocks/react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useViewOnly } from "@/components/editor/view-only"
import { applyProposal, discardProposal, parseProposalActions } from "@/lib/ai-proposal"
import type { PlanAction } from "@/lib/ai-plan"
import { toast } from "sonner"

type Storage = Parameters<typeof applyProposal>[0]

function counts(actions: PlanAction[]) {
  const n = (names: PlanAction["toolName"][]) => actions.filter((a) => names.includes(a.toolName)).length
  return [
    { label: "added", value: n(["addNode"]), tone: "text-diff-add" },
    { label: "changed", value: n(["updateNodeData", "moveNode", "resizeNode"]), tone: "text-diff-change" },
    { label: "removed", value: n(["deleteNode"]), tone: "text-diff-remove" },
    { label: "links", value: n(["addEdge", "deleteEdge"]), tone: "text-text-secondary" },
  ].filter((c) => c.value > 0)
}

/**
 * A pending AI change: what it does, and Apply / Discard for editors. Applying saves a
 * "Before AI" version on the server first, then applies the plan in one undoable step.
 */
export function ProposalCard({ projectId }: { projectId: string }) {
  const viewOnly = useViewOnly()
  const proposal = useStorage((root) => root.proposal ?? null)
  const apply = useMutation(({ storage }) => applyProposal(storage as unknown as Storage), [])
  const discard = useMutation(({ storage }) => discardProposal(storage as unknown as Storage), [])
  const [applying, setApplying] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!proposal) return null
  // Shared storage: read defensively so a malformed proposal can still be discarded.
  const actions = parseProposalActions(proposal.actions)
  const summary = actions ? counts(actions) : []
  const text = typeof proposal.summary === "string" ? proposal.summary : ""
  const prompt = typeof proposal.prompt === "string" ? proposal.prompt : ""

  async function onApply() {
    if (!proposal) return
    setApplying(true)
    setError(null)
    const saved = await fetch(`/api/projects/${projectId}/versions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "ai", label: prompt.trim().slice(0, 120) || "AI change" }),
    }).catch(() => null)
    if (!saved?.ok) {
      setApplying(false)
      return setError("Couldn't save a version first, so nothing was applied. Try again.")
    }
    if (apply()) toast.success("AI changes applied", { description: "Press Ctrl+Z (⌘Z on Mac) to undo." })
    else setError("The canvas isn't ready yet. Reload the page and try again.")
    setApplying(false)
  }

  return (
    <section
      aria-label="Proposed AI changes"
      className="mx-3 mb-2 rounded-xl border border-accent-ai/30 bg-accent-ai/10 px-3 py-2.5"
    >
      <p className="text-xs font-medium text-text-primary">Proposed changes</p>
      <p className="mt-1 line-clamp-3 text-xs text-text-secondary">
        {actions ? text : "This proposal can't be read. Discard it and ask the AI again."}
      </p>
      {summary.length ? (
        <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
          {summary.map((c) => (
            <span key={c.label} className={c.tone}>
              {c.value} {c.label === "links" && c.value === 1 ? "link" : c.label}
            </span>
          ))}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-2 text-xs text-state-error">
          {error}
        </p>
      ) : null}
      {viewOnly ? (
        <p className="mt-2 text-xs text-text-muted">An editor can apply or discard these changes.</p>
      ) : (
        <div className="mt-2.5 flex gap-2">
          <Button size="sm" className="h-7 flex-1 bg-accent-ai text-xs text-white hover:bg-accent-ai/80" onClick={onApply} disabled={applying || !actions}>
            {applying ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden /> : null}
            Apply changes
          </Button>
          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => {
              discard()
              toast("Proposal discarded")
            }} disabled={applying}>
            Discard
          </Button>
        </div>
      )}
    </section>
  )
}
