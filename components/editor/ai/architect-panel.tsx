"use client"

import { useViewOnly, ViewOnlyNote } from "@/components/editor/view-only"
import { useCallback, useEffect, useRef, useState } from "react"
import { useEventListener, useMutation, useStorage, useUpdateMyPresence } from "@liveblocks/react"
import { Bot, Loader2, Undo2 } from "lucide-react"
import { ScrollArea } from "@/components/ui/scroll-area"
import { restoreLatestSnapshot } from "@/lib/canvas-snapshots"
import { MessageInput } from "@/components/editor/ai/message-input"
import { RunTracker, startRun, type ActiveRun } from "@/components/editor/ai/run-tracker"
import { ProposalCard } from "@/components/editor/ai/proposal-card"
import { SLOW_RUN_NOTICE, slowRunNoticeVisible } from "@/components/editor/ai/slow-run"

const STARTER_PROMPTS = ["Design an e-commerce backend", "Create a chat app architecture", "Build a CI/CD pipeline"]
const RUN_TIMEOUT_MS = 120_000

export function ArchitectPanel({ roomId, projectId }: { roomId: string; projectId: string }) {
  const viewOnly = useViewOnly()
  const [input, setInput] = useState("")
  const [activeRun, setActiveRun] = useState<ActiveRun | null>(null)
  const [starting, setStarting] = useState(false)
  const [statusText, setStatusText] = useState("")
  const [notice, setNotice] = useState<string | null>(null)
  const [slowRunStartedAt, setSlowRunStartedAt] = useState<number | null>(null)
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const updateMyPresence = useUpdateMyPresence()

  // Written server-side: the design route adds the prompt, the agent adds the reply.
  const messages = useStorage((root) =>
    Object.entries(root.architect ?? {})
      .map(([id, m]) => ({ id, ...m }))
      .sort((a, b) => a.createdAt - b.createdAt)
  )
  const latestReplyAt = useStorage((root) =>
    Math.max(0, ...Object.values(root.architect ?? {}).filter((m) => m.role === "assistant").map((m) => m.createdAt))
  )
  const shownNotice = notice ?? (slowRunNoticeVisible(slowRunStartedAt, latestReplyAt ?? 0) ? SLOW_RUN_NOTICE : null)
  const canUndo = useStorage((root) => (root.snapshots ? Object.keys(root.snapshots).length > 0 : false))
  const undoAiChange = useMutation(({ storage }) => restoreLatestSnapshot(storage), [])

  const busy = starting || activeRun !== null

  useEventListener(({ event }) => {
    if (event.type === "ai-status") setStatusText(event.message)
  })

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight })
  }, [messages?.length])

  useEffect(() => () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
  }, [])

  const finish = useCallback(
    (status?: string) => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
      setActiveRun(null)
      setStatusText("")
      updateMyPresence({ thinking: false })
      // FAILED runs post their own reply; anything else ended before the agent could.
      if (status && status !== "COMPLETED" && status !== "FAILED") {
        setNotice("The AI run stopped unexpectedly. Your canvas was not changed.")
      }
    },
    [updateMyPresence]
  )

  const send = async (prompt: string) => {
    if (!prompt.trim() || busy) return
    setInput("")
    setNotice(null)
    setSlowRunStartedAt(null)
    setStarting(true)
    setStatusText("ArchFlow AI is analyzing your request…")
    updateMyPresence({ thinking: true })
    const startedAt = Date.now()
    try {
      const run = await startRun("/api/ai/design", { prompt, roomId }, "/api/ai/design/token")
      setActiveRun(run)
      timeoutRef.current = setTimeout(() => {
        // UI reset only: the run may still finish; its reply clears the notice.
        finish()
        setSlowRunStartedAt(startedAt)
      }, RUN_TIMEOUT_MS)
    } catch (err) {
      finish()
      setNotice(err instanceof Error ? err.message : "Couldn't reach ArchFlow AI. Please try again.")
    } finally {
      setStarting(false)
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {activeRun && <RunTracker run={activeRun} onFinished={finish} />}

      <ScrollArea className="min-h-0 flex-1" ref={scrollRef}>
        <div className="px-4 pb-2 pt-3">
          {!messages || messages.length === 0 ? (
            <div className="flex flex-col items-center gap-5 py-8 text-center">
              <svg viewBox="0 0 64 56" className="h-14 w-16" aria-hidden="true">
                <ellipse cx="36" cy="49" rx="22" ry="4.5" fill="black" opacity="0.45" />
                <rect x="12" y="8" width="40" height="30" rx="5" style={{ fill: "var(--color-diff-add)", fillOpacity: 0.12, stroke: "var(--color-diff-add)" }} strokeWidth="1.5" />
                <path d="M18 14 H34" style={{ stroke: "var(--color-diff-add)" }} strokeOpacity="0.55" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <div>
                <p className="font-display text-sm font-semibold text-text-primary">The architect proposes. You decide.</p>
                <p className="mt-1.5 text-xs leading-5 text-text-muted">
                  Describe a system and it is laid out on the board. Changes to existing work arrive as a proposal
                  you can apply or discard.
                </p>
              </div>
              <div className="flex w-full flex-col gap-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    onClick={() => setInput(prompt)}
                    className="w-full rounded-md border border-accent-ai/40 bg-accent-ai/10 px-3.5 py-2.5 text-left text-xs text-accent-ai-text transition-colors hover:border-diff-add/60 hover:bg-accent-ai/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-diff-add"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <ol className="flex flex-col gap-3 pb-2">
              {messages.map((m) =>
                m.role === "assistant" ? (
                  <li key={m.id} className="flex justify-start gap-2">
                    <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-accent-ai/15">
                      <Bot className="h-3 w-3 text-accent-ai-text" aria-hidden="true" />
                    </span>
                    <p className="max-w-[85%] rounded-lg rounded-bl-sm border border-border-subtle bg-bg-elevated px-4 py-2.5 text-sm text-accent-ai-text">
                      {m.content}
                    </p>
                  </li>
                ) : (
                  <li key={m.id} className="flex flex-col items-end gap-0.5">
                    <span className="text-[10px] text-text-faint">{m.sender}</span>
                    <p className="max-w-[85%] rounded-lg rounded-br-sm bg-accent-chat px-4 py-2.5 text-sm font-medium text-bg-base">
                      {m.content}
                    </p>
                  </li>
                )
              )}
            </ol>
          )}
        </div>
      </ScrollArea>

      {busy && statusText && (
        <div role="status" className="mx-3 mb-2 flex items-center gap-2 rounded-xl border border-accent-ai/20 bg-accent-ai/10 px-3 py-2 text-xs text-accent-ai-text">
          <Loader2 className="h-3 w-3 shrink-0 animate-spin" aria-hidden="true" />
          <span className="truncate">{statusText}</span>
        </div>
      )}

      {shownNotice && !busy && (
        <p role="alert" className="mx-3 mb-2 rounded-lg border border-state-warning/30 bg-state-warning/10 px-3 py-2 text-xs text-state-warning">
          {shownNotice}
        </p>
      )}

      <ProposalCard projectId={projectId} />

      {viewOnly ? <ViewOnlyNote /> : null}

      {canUndo && !busy && !viewOnly && (
        <div className="mx-3 mb-2 flex justify-end">
          <button
            type="button"
            onClick={() => undoAiChange()}
            className="flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs text-text-muted transition-colors hover:bg-bg-subtle hover:text-text-primary"
          >
            <Undo2 className="h-3 w-3" aria-hidden="true" />
            Undo last AI change
          </button>
        </div>
      )}

      {viewOnly ? null : <MessageInput
        value={input}
        onChange={setInput}
        onSubmit={() => send(input)}
        placeholder="Describe your system…"
        busy={busy}
        busyLabel="Thinking…"
        accent="ai"
      />}
    </div>
  )
}
