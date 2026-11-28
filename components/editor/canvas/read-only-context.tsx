"use client"

import { createContext, useContext } from "react"

/** True when the canvas is shown read-only (the public demo). Disables all editing affordances. */
export const CanvasReadOnlyContext = createContext(false)

export function useCanvasReadOnly() {
  return useContext(CanvasReadOnlyContext)
}
