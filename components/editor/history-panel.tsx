"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useMutation, useSyncStatus } from "@liveblocks/react"
import { History, Loader2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { FlowPreview, type PreviewEdge, type PreviewNode } from "@/components/editor/flow-preview"
import { replaceFlow, type SavedFlow } from "@/lib/canvas-snapshots"
import { cn } from "@/lib/utils"
import { useViewOnly } from "@/components/editor/view-only"

type VersionKind = "MANUAL" | "AUTO" | "AI" | "RESTORE"
interface VersionItem {
  id: string
  kind: VersionKind
  label: string | null
  createdByName: string | null
  nodeCount: number
  createdAt: string
}
type Flow = { nodes: Record<string, PreviewNode>; edges: Record<string, PreviewEdge> }
type Notice = { tone: "status" | "alert"; text: string } | null

interface HistoryPanelProps {
  isOpen: boolean
  projectId: string
  onClose: () => void
  /** Called after a version has been applied to the canvas. */
  onRestored: () => void
}

function versionTitle(v: VersionItem) {
  if (v.kind === "AUTO") return "Autosave"
  if (v.kind === "AI") return `Before AI: ${v.label ?? "design change"}`
  return v.label ?? (v.kind === "MANUAL" ? "Saved version" : "Before restore")
}

function dayLabel(date: Date) {
  const today = new Date()
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)
  if (date.toDateString() === today.toDateString()) return "Today"
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday"
  return date.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" })
}

function groupByDay(versions: VersionItem[]) {
  const groups: { day: string; items: VersionItem[] }[] = []
  for (const v of versions) {
    const day = dayLabel(new Date(v.createdAt))
    const last = groups.at(-1)
    if (last?.day === day) last.items.push(v)
    else groups.push({ day, items: [v] })
  }
  return groups
}

async function errorMessage(res: Response, fallback: string) {
  const body = (await res.json().catch(() => null)) as { error?: string } | null
  return body?.error ?? fallback
}

export function HistoryPanel({ isOpen, projectId, onClose, onRestored }: HistoryPanelProps) {
  const viewOnly = useViewOnly()
  const [versions, setVersions] = useState<VersionItem[] | null>(null)
  const [name, setName] = useState("")
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<Notice>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [listFailed, setListFailed] = useState(false)
  const [preview, setPreview] = useState<{ id: string; flow: Flow | null; failed: boolean } | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [restoring, setRestoring] = useState(false)
  // The backup taken before a restore is the server's copy of the room, so only
  // restore once this client's own edits have reached it.
  const synced = useSyncStatus() === "synchronized"
  const listRequestRef = useRef(0)

  const applyFlow = useMutation(({ storage }, data: SavedFlow) => replaceFlow(storage, data), [])

  const load = useCallback(() => {
    // Only the newest request may update the list; an older response arriving
    // late (e.g. the on-open load after a save) would hide new versions.
    const request = ++listRequestRef.current
    const current = () => request === listRequestRef.current
    return fetch(`/api/projects/${projectId}/versions`)
      .then((res) => (res.ok ? (res.json() as Promise<{ versions: VersionItem[] }>) : Promise.reject(res)))
      .then((body) => {
        if (!current()) return
        setVersions(body.versions)
        setListFailed(false)
      })
      .catch(() => {
        if (!current()) return
        setVersions((v) => v ?? [])
        setListFailed(true)
      })
  }, [projectId])

  useEffect(() => {
    if (isOpen) load()
  }, [isOpen, load])

  function select(versionId: string | null) {
    setSelected(versionId)
    setConfirming(false)
    setPreview(versionId ? { id: versionId, flow: null, failed: false } : null)
    if (!versionId) return
    // Ignore a late response for a row that is no longer selected.
    const settle = (flow: Flow | null) =>
      setPreview((p) => (p?.id === versionId ? { id: versionId, flow, failed: flow === null } : p))
    fetch(`/api/projects/${projectId}/versions/${versionId}`)
      .then((res) => (res.ok ? (res.json() as Promise<{ version: { data: Flow } }>) : Promise.reject(res)))
      .then((body) => settle(body.version.data))
      .catch(() => settle(null))
  }

  async function save() {
    setSaving(true)
    setNotice(null)
    const label = name.trim()
    const res = await fetch(`/api/projects/${projectId}/versions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(label ? { label } : {}),
    }).catch(() => null)
    setSaving(false)
    if (!res?.ok) {
      setNotice({ tone: "alert", text: res ? await errorMessage(res, "Couldn't save the version.") : "Couldn't save the version." })
      return
    }
    setName("")
    setNotice({ tone: "status", text: "Version saved" })
    await load()
  }

  async function restore(versionId: string) {
    setRestoring(true)
    setNotice(null)
    const failed = (text = "Couldn't restore this version.") => {
      setRestoring(false)
      setNotice({ tone: "alert", text })
    }
    const res = await fetch(`/api/projects/${projectId}/versions/${versionId}/restore`, { method: "POST" }).catch(() => null)
    if (!res?.ok) return failed(res ? await errorMessage(res, "Couldn't restore this version.") : undefined)

    const body = (await res.json().catch(() => null)) as { data?: SavedFlow } | null
    if (!body?.data) return failed()
    if (!applyFlow(body.data)) return failed("The canvas isn't ready yet. Reload the page and try again.")

    setRestoring(false)
    select(null)
    setNotice({ tone: "status", text: "Version restored. Undo with Ctrl+Z (⌘Z on Mac)" })
    onRestored()
    await load()
  }

  return (
    <aside
      aria-label="Version history"
      className={cn(
        "fixed z-40 flex flex-col overflow-hidden rounded-3xl border border-border-subtle bg-bg-surface/95 backdrop-blur-xl transition-transform duration-200 inset-x-2 bottom-14 h-[70dvh] md:inset-x-auto md:inset-y-3 md:bottom-14 md:right-3 md:top-15 md:h-auto md:w-84",
        isOpen ? "translate-x-0 translate-y-0" : "pointer-events-none translate-y-[calc(100%+5rem)] md:translate-y-0 md:translate-x-[calc(100%+1rem)]"
      )}
      inert={!isOpen}
    >
      <div aria-hidden="true" className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-border-default md:hidden" />
      <div className="flex shrink-0 items-center gap-3 border-b border-border-default px-5 py-4">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-bg-subtle">
          <History className="h-4 w-4 text-text-secondary" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-text-primary">Version history</p>
          <p className="text-xs text-text-muted">Autosaves while you edit</p>
        </div>
        <button
          onClick={onClose}
          aria-label="Close version history"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-bg-subtle hover:text-text-primary"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {viewOnly ? null : <form
        className="flex shrink-0 gap-2 px-4 pt-4"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <Input
          aria-label="Version name"
          placeholder="Name (optional)"
          value={name}
          maxLength={80}
          onChange={(e) => setName(e.target.value)}
          className="h-8 text-xs"
        />
        <Button type="submit" size="sm" disabled={saving} className="shrink-0">
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : null}
          Save version
        </Button>
      </form>}

      {notice ? (
        <p
          role={notice.tone}
          className={cn(
            "mx-4 mt-3 rounded-lg border px-3 py-2 text-xs",
            notice.tone === "alert"
              ? "border-state-error/30 bg-state-error/10 text-state-error"
              : "border-border-subtle bg-bg-subtle text-text-secondary"
          )}
        >
          {notice.text}
        </p>
      ) : null}

      <ScrollArea className="mt-3 min-h-0 flex-1">
        <div className="px-4 pb-4">
          {listFailed ? (
            <p role="alert" className="mb-2 rounded-lg border border-state-error/30 bg-state-error/10 px-3 py-2 text-xs text-state-error">
              {"Couldn't load version history."}
            </p>
          ) : null}
          {versions === null ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-text-muted" aria-label="Loading versions" />
            </div>
          ) : versions.length === 0 ? (
            <p className="py-8 text-center text-xs leading-relaxed text-text-muted">
              {viewOnly
                ? "No versions yet."
                : "No versions yet. ArchFlow saves one automatically every 10 minutes while you edit, or save one now."}
            </p>
          ) : (
            groupByDay(versions).map((group) => (
              <section key={group.day} className="mt-2 first:mt-0">
                <h3 className="px-1 py-2 text-xs font-medium text-text-muted">{group.day}</h3>
                <ul className="space-y-1">
                  {group.items.map((v) => {
                    const isSelected = selected === v.id
                    return (
                      <li key={v.id} className={cn("rounded-xl", isSelected && "bg-bg-subtle")}>
                        <button
                          type="button"
                          aria-expanded={isSelected}
                          onClick={() => select(isSelected ? null : v.id)}
                          className="w-full rounded-xl px-3 py-2 text-left transition-colors hover:bg-bg-subtle"
                        >
                          <span className="block truncate text-sm text-text-primary">{versionTitle(v)}</span>
                          <span className="mt-0.5 flex gap-2 text-xs text-text-muted">
                            <span>{new Date(v.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                            {v.createdByName ? <span className="truncate">{v.createdByName}</span> : null}
                            <span className="ml-auto shrink-0">
                              {v.nodeCount} {v.nodeCount === 1 ? "node" : "nodes"}
                            </span>
                          </span>
                        </button>

                        {isSelected ? (
                          <div className="px-3 pb-3">
                            <div className="overflow-hidden rounded-lg border border-border-subtle bg-bg-base">
                              {preview?.id === v.id && preview.failed ? (
                                <p role="alert" className="py-6 text-center text-xs text-state-error">
                                  {"Couldn't load this version."}
                                </p>
                              ) : preview?.id === v.id && preview.flow ? (
                                Object.keys(preview.flow.nodes).length > 0 ? (
                                  <FlowPreview
                                    nodes={Object.values(preview.flow.nodes)}
                                    edges={Object.values(preview.flow.edges)}
                                    idPrefix={`version-${v.id}`}
                                  />
                                ) : (
                                  <p className="py-6 text-center text-xs text-text-muted">Empty canvas</p>
                                )
                              ) : (
                                <div className="flex justify-center py-6">
                                  <Loader2 className="h-4 w-4 animate-spin text-text-muted" aria-label="Loading preview" />
                                </div>
                              )}
                            </div>
                            {viewOnly || (preview?.id === v.id && preview.failed) ? null : confirming ? (
                              <div className="mt-2 flex items-center gap-2">
                                <p className="flex-1 text-xs text-text-secondary">Replace the canvas?</p>
                                <Button size="sm" variant="ghost" onClick={() => setConfirming(false)} disabled={restoring}>
                                  Cancel
                                </Button>
                                <Button
                                  size="sm"
                                  onClick={() => void restore(v.id)}
                                  disabled={restoring || !synced}
                                  title={synced ? undefined : "Waiting for your changes to sync"}
                                >
                                  {restoring ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : null}
                                  Restore
                                </Button>
                              </div>
                            ) : (
                              <Button size="sm" variant="outline" className="mt-2 w-full" onClick={() => setConfirming(true)}>
                                Restore this version
                              </Button>
                            )}
                          </div>
                        ) : null}
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))
          )}
        </div>
      </ScrollArea>
    </aside>
  )
}
