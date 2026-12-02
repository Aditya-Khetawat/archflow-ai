"use client"

import { useViewOnly, ViewOnlyNote } from "@/components/editor/view-only"
import { useCallback, useEffect, useState } from "react"
import dynamic from "next/dynamic"
import { Download, FileText, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { RunTracker, startRun, type ActiveRun } from "@/components/editor/ai/run-tracker"
import { ListSkeleton } from "@/components/ui/skeleton"

const SpecMarkdown = dynamic(() => import("@/components/editor/ai/spec-markdown"), {
  loading: () => <Spinner />,
})

interface SpecItem {
  id: string
  createdAt: string
  title?: string
}

const RUN_TIMEOUT_MS = 300_000

function formatSpecDate(date: string) {
  return new Date(date).toLocaleString([], { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" })
}

function Spinner() {
  return (
    <div className="flex items-center justify-center py-8">
      <Loader2 className="h-5 w-5 animate-spin text-text-muted" aria-label="Loading" />
    </div>
  )
}

export function SpecsPanel({ projectId, roomId, isVisible }: { projectId: string; roomId: string; isVisible: boolean }) {
  const viewOnly = useViewOnly()
  const [specs, setSpecs] = useState<SpecItem[] | null>(null) // null = not loaded yet
  const [activeRun, setActiveRun] = useState<ActiveRun | null>(null)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<{ spec: SpecItem; markdown: string | null; failed: boolean } | null>(null)
  const generating = starting || activeRun !== null

  const fetchSpecs = useCallback(() => {
    fetch(`/api/projects/${projectId}/specs`)
      .then((res) => (res.ok ? res.json() : []))
      .then((data: unknown) => setSpecs(Array.isArray(data) ? (data as SpecItem[]) : []))
      .catch(() => setSpecs([]))
  }, [projectId])

  useEffect(() => {
    if (isVisible) fetchSpecs()
  }, [isVisible, fetchSpecs])

  useEffect(() => {
    if (!activeRun) return
    const timer = setTimeout(() => {
      setActiveRun(null)
      setError("Spec generation is taking longer than expected. It will appear here when it finishes.")
    }, RUN_TIMEOUT_MS)
    return () => clearTimeout(timer)
  }, [activeRun])

  const onFinished = useCallback(
    (status: string) => {
      setActiveRun(null)
      if (status === "COMPLETED") fetchSpecs()
      else setError("Spec generation failed. Please try again.")
    },
    [fetchSpecs]
  )

  const generate = async () => {
    setStarting(true)
    setError(null)
    try {
      // The server builds the spec input from room storage; nothing else is sent.
      setActiveRun(await startRun("/api/ai/spec", { roomId }, "/api/ai/spec/token"))
    } catch (err) {
      setError(err instanceof Error ? err.message : "Spec generation failed. Please try again.")
    } finally {
      setStarting(false)
    }
  }

  const openPreview = async (spec: SpecItem) => {
    setPreview({ spec, markdown: null, failed: false })
    try {
      const res = await fetch(`/api/projects/${projectId}/specs/${spec.id}`)
      if (!res.ok) throw new Error()
      const markdown = await res.text()
      setPreview((p) => (p?.spec.id === spec.id ? { ...p, markdown } : p))
    } catch {
      setPreview((p) => (p?.spec.id === spec.id ? { ...p, failed: true } : p))
    }
  }

  const downloadHref = (specId: string) => `/api/projects/${projectId}/specs/${specId}/download`

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
      {activeRun && <RunTracker run={activeRun} onFinished={onFinished} />}

      {viewOnly ? <ViewOnlyNote className="" /> : <Button onClick={generate} disabled={generating} className="w-full rounded-xl bg-accent-ai text-white hover:bg-accent-ai/80 disabled:opacity-60">
        {generating ? (
          <>
            <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
            Generating…
          </>
        ) : (
          "Generate spec"
        )}
      </Button>}

      {error && (
        <p role="alert" className="rounded-lg border border-state-error/30 bg-state-error/10 px-3 py-2 text-xs text-state-error">
          {error}
        </p>
      )}

      {specs === null ? (
        <ListSkeleton label="Loading specs" />
      ) : specs.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
          <FileText className="h-8 w-8 text-text-faint" />
          <p className="text-xs text-text-muted">No specs yet. Generate one from the current canvas.</p>
        </div>
      ) : (
        <ScrollArea className="min-h-0 flex-1">
          <ul className="flex flex-col gap-2 pr-1">
            {specs.map((spec) => (
              <li key={spec.id} className="flex items-center gap-2 rounded-xl border border-border-subtle bg-bg-elevated px-3 py-2.5 transition-colors hover:border-border-default">
                <button type="button" onClick={() => openPreview(spec)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-bg-subtle">
                    <FileText className="h-3.5 w-3.5 text-text-muted" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-medium text-text-primary">{spec.title ?? "Technical spec"}</span>
                    <span className="block text-[10px] text-text-faint">{formatSpecDate(spec.createdAt)}</span>
                  </span>
                </button>
                <a
                  href={downloadHref(spec.id)}
                  download
                  aria-label={`Download ${spec.title ?? "spec"} from ${formatSpecDate(spec.createdAt)}`}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-text-muted hover:bg-bg-subtle hover:text-text-primary"
                >
                  <Download className="h-3.5 w-3.5" />
                </a>
              </li>
            ))}
          </ul>
        </ScrollArea>
      )}

      <Dialog open={preview !== null} onOpenChange={(open) => !open && setPreview(null)}>
        <DialogContent showCloseButton className="w-[80vw] max-w-[80vw] border-border-default bg-bg-surface">
          <DialogHeader>
            <DialogTitle className="pr-6 text-sm font-medium text-text-primary">
              {preview ? `${preview.spec.title ?? "Technical spec"}, ${formatSpecDate(preview.spec.createdAt)}` : "Technical spec"}
            </DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-[calc(85vh-8rem)] rounded-xl border border-border-subtle bg-bg-elevated">
            <div className="p-4">
              {preview?.failed ? (
                <p className="py-8 text-center text-xs text-text-muted">This spec couldn&apos;t be loaded. Try downloading it instead.</p>
              ) : preview?.markdown ? (
                <SpecMarkdown markdown={preview.markdown} />
              ) : (
                <Spinner />
              )}
            </div>
          </ScrollArea>
          {preview && (
            <div className="flex justify-end border-t border-border-default pt-3">
              <a
                href={downloadHref(preview.spec.id)}
                download
                className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-border-subtle px-3 text-xs text-text-secondary hover:border-border-default hover:text-text-primary"
              >
                <Download className="h-3 w-3" />
                Download
              </a>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
