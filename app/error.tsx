"use client" // Error boundaries must be Client Components

import { useEffect } from "react"
import Link from "next/link"
import { BrandGlyph } from "@/components/brand-mark"
import styles from "@/components/landing/landing.module.css"

/** Any page that throws while rendering lands here instead of Next's unstyled default. */
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <main className={`flex min-h-dvh flex-1 items-center justify-center px-5 ${styles.mat}`}>
      <div role="alert" className="flex max-w-md flex-col items-center gap-6 text-center">
        <BrandGlyph className="h-12 w-12" />
        <div className="flex flex-col gap-2">
          <h1 className="font-display text-2xl font-semibold text-text-primary">Something went wrong</h1>
          <p className="text-sm leading-relaxed text-text-muted">
            This page couldn&apos;t load. Your boards are saved; try again, or head back to them.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => retry()}
            className="inline-flex items-center justify-center rounded-md bg-accent-primary px-4 py-2 text-sm font-semibold text-bg-base shadow-[var(--shadow-block)] transition-colors hover:bg-accent-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-wood"
          >
            Try again
          </button>
          <Link
            href="/editor"
            className="inline-flex items-center justify-center rounded-md border border-border-subtle px-4 py-2 text-sm font-medium text-text-primary transition-colors hover:bg-bg-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-wood"
          >
            Go to your boards
          </Link>
        </div>
      </div>
    </main>
  )
}
