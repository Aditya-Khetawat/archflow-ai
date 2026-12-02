"use client"

import { Toaster as Sonner } from "sonner"

/** App-wide toasts for brief confirmations ("Invited…", "Copied…"). Errors stay inline, next to what failed. */
export function Toaster() {
  return (
    <Sonner
      theme="dark"
      position="bottom-center"
      // Clear of the canvas controls and the Liveblocks badge.
      offset={72}
      // On phones the shape toolbar sits higher (see shape-panel.tsx).
      mobileOffset={{ bottom: 140 }}
      toastOptions={{
        classNames: {
          toast: "!rounded-xl !border-border-default !bg-bg-elevated !text-text-primary !text-sm",
          description: "!text-text-muted",
        },
      }}
    />
  )
}
