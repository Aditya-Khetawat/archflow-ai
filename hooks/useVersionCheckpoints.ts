"use client"

import { useEffect, useRef } from "react"
import { useStorage } from "@liveblocks/react"

/** How often an editor with unsaved changes nudges the server. The server allows one autosave per 10 minutes. */
export const NUDGE_INTERVAL_MS = 60_000

/**
 * Nudges the server to take an autosave while the canvas is changing, and once
 * more when the tab is hidden or closed. The request carries no canvas data: the
 * server reads the room itself and decides whether a version is due.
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
      fetch(url, { method: "POST", keepalive: true })
        .then((res) => {
          if (res.ok) dirtyRef.current = false
        })
        .catch(() => {})
    }
    const flush = () => {
      if (!dirtyRef.current) return
      if (navigator.sendBeacon?.(url)) dirtyRef.current = false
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
