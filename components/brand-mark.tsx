import Link from "next/link"

/** A cut block of museum board: the ArchFlow mark. */
export function BrandGlyph({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path d="M6 9 L19 9 L26 16 L26 27 L6 27 Z" fill="rgba(0,0,0,0.55)" transform="translate(2 2)" />
      <path d="M4 7 L19 7 L26 14 L26 25 L4 25 Z" fill="var(--color-text-primary)" />
      <path d="M19 7 L19 14 L26 14 Z" fill="var(--color-accent-wood)" />
    </svg>
  )
}

export function BrandMark({ href = "/", compact = false }: { href?: string; compact?: boolean }) {
  return (
    <Link href={href} className="group flex shrink-0 items-center gap-2.5 rounded-md">
      <BrandGlyph className="h-7 w-7 transition-transform duration-300 ease-out group-hover:-translate-y-0.5" />
      <span className={`whitespace-nowrap font-display text-[15px] font-semibold text-text-primary ${compact ? "sr-only sm:not-sr-only" : ""}`}>
        ArchFlow AI
      </span>
    </Link>
  )
}
