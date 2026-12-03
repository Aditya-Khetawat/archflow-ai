import type { Metadata } from "next"
import Link from "next/link"
import { BrandGlyph } from "@/components/brand-mark"
import styles from "@/components/landing/landing.module.css"

export const metadata: Metadata = { title: "Page not found" }

const primary =
  "inline-flex items-center justify-center rounded-md bg-accent-primary px-4 py-2 text-sm font-semibold text-bg-base shadow-[var(--shadow-block)] transition-colors hover:bg-accent-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-wood"
const secondary =
  "inline-flex items-center justify-center rounded-md border border-border-subtle px-4 py-2 text-sm font-medium text-text-primary transition-colors hover:bg-bg-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-wood"

export default function NotFound() {
  return (
    <main className={`flex min-h-dvh flex-1 items-center justify-center px-5 ${styles.mat}`}>
      <div className="flex max-w-md flex-col items-center gap-6 text-center">
        <BrandGlyph className="h-12 w-12" />
        <div className="flex flex-col gap-2">
          <p className="label-stamp text-xs text-text-muted">404</p>
          <h1 className="font-display text-2xl font-semibold text-text-primary">Nothing on this part of the board</h1>
          <p className="text-sm leading-relaxed text-text-muted">
            The page you were looking for doesn&apos;t exist or has moved.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          <Link href="/editor" className={primary}>
            Go to your boards
          </Link>
          <Link href="/" className={secondary}>
            Home
          </Link>
        </div>
      </div>
    </main>
  )
}
