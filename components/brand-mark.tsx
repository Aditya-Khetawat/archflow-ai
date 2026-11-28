import Link from "next/link"

export function BrandMark({ href = "/", compact = false }: { href?: string; compact?: boolean }) {
  return (
    <Link href={href} className="flex shrink-0 items-center gap-2.5" aria-label="ArchFlow AI home">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent-primary text-xs font-bold leading-none text-bg-base">
        A
      </span>
      <span className={`whitespace-nowrap text-sm font-semibold text-text-primary ${compact ? "hidden sm:inline" : ""}`}>
        ArchFlow AI
      </span>
    </Link>
  )
}
