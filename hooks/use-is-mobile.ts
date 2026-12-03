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

/** From Tailwind's `lg` breakpoint up there is room for both side panels beside the canvas. */
const WIDE_QUERY = "(min-width: 1024px)"

function subscribeWide(onChange: () => void) {
  const media = window.matchMedia(WIDE_QUERY)
  media.addEventListener("change", onChange)
  return () => media.removeEventListener("change", onChange)
}

/** True on desktop-sized screens. True during server rendering (desktop layout first). */
export function useIsWide() {
  return useSyncExternalStore(
    subscribeWide,
    () => window.matchMedia(WIDE_QUERY).matches,
    () => true
  )
}
