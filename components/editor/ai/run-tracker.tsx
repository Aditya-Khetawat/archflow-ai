"use client"

import { useEffect, useRef } from "react"
import { useRealtimeRun } from "@trigger.dev/react-hooks"

const TERMINAL_STATUSES = new Set([
  "COMPLETED",
  "FAILED",
  "CANCELED",
  "CRASHED",
  "TIMED_OUT",
  "INTERRUPTED",
  "SYSTEM_ERROR",
  "INVALID_PAYLOAD",
  "EXPIRED",
  "ABORTED",
])

export interface ActiveRun {
  runId: string
  token: string
}

/** Subscribes to a Trigger.dev run and reports its final status once. Renders nothing. */
export function RunTracker({ run: { runId, token }, onFinished }: { run: ActiveRun; onFinished: (status: string) => void }) {
  const { run } = useRealtimeRun(runId, { accessToken: token })
  const firedRef = useRef(false)

  useEffect(() => {
    if (!run || firedRef.current || !TERMINAL_STATUSES.has(run.status)) return
    firedRef.current = true
    onFinished(run.status)
  }, [run, onFinished])

  return null
}

async function errorFrom(res: Response, fallback: string) {
  const { error } = (await res.json().catch(() => ({}))) as { error?: string }
  return new Error(error ?? fallback)
}

/** Starts an AI run and fetches a read-only token scoped to it. Throws with a user-facing message. */
export async function startRun(startUrl: string, body: unknown, tokenUrl: string): Promise<ActiveRun> {
  const res = await fetch(startUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw await errorFrom(res, "Couldn't start the request. Please try again.")
  const { runId } = (await res.json()) as { runId: string }

  const tokenRes = await fetch(tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ runId }),
  })
  if (!tokenRes.ok) throw await errorFrom(tokenRes, "Couldn't track the request's progress.")
  const { token } = (await tokenRes.json()) as { token: string }
  return { runId, token }
}
