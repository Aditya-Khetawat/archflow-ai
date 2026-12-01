"use client"

import { useSyncExternalStore } from "react"

/** Phones: below Tailwind's `md` breakpoint, panels become bottom sheets. */
const QUERY = "(max-width: 767px)"

function subscribe(onChange: () => void) {
  const media = window.matchMedia(QUERY)
  media.addEventListener("change", onChange)
  return () => media.removeEventListener("change", onChange)
}

/** True on phone-sized screens. False during server rendering (desktop layout first). */
export function useIsMobile() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false
  )
}
