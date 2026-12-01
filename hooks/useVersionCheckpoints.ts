"use client"

import { useEffect, useRef } from "react"
import { useStorage } from "@liveblocks/react"
import type { CheckpointResult } from "@/lib/canvas-versions"

/** How often an editor with unsaved changes nudges the server. The server allows one autosave per 10 minutes. */
export const NUDGE_INTERVAL_MS = 60_000

/**
 * Whether a checkpoint response means this editor's changes are taken care of.
 * "recent" is not: the edits still need an autosave once the window opens.
 */
export function checkpointSettled(result: CheckpointResult | null): boolean {
  return result !== null && (result.saved || result.reason !== "recent")
}

/**
 * Nudges the server to take an autosave while the canvas is changing, and sends a
 * final checkpoint when the tab is hidden or closed so a session's last edits are
 * kept. The requests carry no canvas data: the server reads the room itself and
 * decides whether a version is due.
 */
export function useVersionCheckpoints(projectId: string, enabled: boolean) {
  const flow = useStorage((root) => root.flow)
  const dirtyRef = useRef(false)
  const firstFlowRef = useRef(flow)

  useEffect(() => {
    // The first value is the canvas as loaded, not an edit.
    if (flow !== firstFlowRef.current) dirtyRef.current = true
  }, [flow])

  useEffect(() => {
    if (!enabled) return
    const url = `/api/projects/${projectId}/versions/checkpoint`

    const nudge = () => {
      if (!dirtyRef.current) return
      fetch(url, { method: "POST" })
        .then((res) => (res.ok ? (res.json() as Promise<CheckpointResult>) : null))
        .then((result) => {
          if (checkpointSettled(result)) dirtyRef.current = false
        })
        .catch(() => {})
    }
    // Fire-and-forget: the response can't be read, so the edits stay pending. If the
    // tab comes back, the next nudge settles them (usually as "unchanged").
    const flush = () => {
      if (dirtyRef.current) navigator.sendBeacon?.(`${url}?final=1`)
    }
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush()
    }

    const timer = setInterval(nudge, NUDGE_INTERVAL_MS)
    window.addEventListener("pagehide", flush)
    document.addEventListener("visibilitychange", onVisibility)
    return () => {
      clearInterval(timer)
      window.removeEventListener("pagehide", flush)
      document.removeEventListener("visibilitychange", onVisibility)
    }
  }, [projectId, enabled])
}
