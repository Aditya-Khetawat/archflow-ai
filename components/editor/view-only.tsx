"use client"

import { createContext, useContext } from "react"

/** True when the signed-in user is a viewer of the open project. */
export const ViewOnlyContext = createContext(false)

export const useViewOnly = () => useContext(ViewOnlyContext)

/** Shown in place of controls a viewer can't use. */
export function ViewOnlyNote({ className = "mx-3 mb-3" }: { className?: string }) {
  return (
    <p className={`${className} rounded-xl border border-border-subtle bg-bg-subtle px-3 py-2.5 text-xs text-text-muted`}>
      You have view-only access to this project.
    </p>
  )
}
