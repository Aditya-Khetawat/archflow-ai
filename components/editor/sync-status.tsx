"use client"

import { useStatus, useSyncStatus } from "@liveblocks/react"
import { Check, Loader2, WifiOff } from "lucide-react"

/**
 * Shows whether this browser's edits have reached the server. The canvas is stored
 * by Liveblocks as you edit, so there is no separate save step.
 */
export function SyncStatus() {
  const connection = useStatus()
  const sync = useSyncStatus({ smooth: true })

  const offline = connection === "reconnecting" || connection === "disconnected"
  const label = offline ? "Reconnecting…" : sync === "synchronizing" ? "Saving…" : "Saved"
  const Icon = offline ? WifiOff : sync === "synchronizing" ? Loader2 : Check

  return (
    <span
      role="status"
      aria-live="polite"
      className={`flex items-center gap-1.5 px-2 text-xs ${offline ? "text-state-warning" : "text-text-muted"}`}
    >
      <Icon className={`h-3.5 w-3.5 ${sync === "synchronizing" && !offline ? "animate-spin" : ""}`} aria-hidden="true" />
      <span className="sr-only sm:not-sr-only">{label}</span>
    </span>
  )
}
