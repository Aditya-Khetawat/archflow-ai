import Link from "next/link"
import { ArrowUpRight, Check, Undo2 } from "lucide-react"
import { BrandGlyph, BrandMark } from "@/components/brand-mark"
import { HeroModel } from "@/components/landing/hero-model"
import { NODE_COLORS } from "@/types/canvas"
import styles from "./landing.module.css"

const REPO_URL = "https://github.com/Aditya-Khetawat/archflow-ai"

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-text-primary"
const paperBlock = `inline-flex items-center justify-center gap-2 rounded-md bg-text-primary px-5 py-3 text-sm font-semibold text-bg-base shadow-[var(--shadow-block)] transition-[transform,box-shadow] duration-200 ease-out hover:-translate-y-0.5 active:translate-y-0 ${focusRing}`
const outlineBlock = `inline-flex items-center justify-center gap-2 rounded-md border border-border-subtle bg-bg-surface/60 px-5 py-3 text-sm font-medium text-text-primary transition-colors hover:border-text-faint hover:bg-bg-elevated ${focusRing}`
const navLink = `rounded-md px-3 py-1.5 text-sm text-text-secondary transition-colors hover:text-text-primary ${focusRing}`

export function LandingPage({ demoAvailable }: { demoAvailable: boolean }) {
  const startHref = "/sign-up"
  return (
    <div className="min-h-dvh bg-bg-base text-text-primary">
      <div className={styles.matLit}>
        <header className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8">
          <BrandMark />
          <nav aria-label="Main" className="flex items-center gap-1">
            {demoAvailable ? (
              <Link href="/demo" className={`hidden sm:inline-flex ${navLink}`}>
                Live demo
              </Link>
            ) : null}
            <a href={`${REPO_URL}/blob/main/ARCHITECTURE.md`} className={`hidden md:inline-flex ${navLink}`}>
              Architecture
            </a>
            <a href={REPO_URL} className={`hidden sm:inline-flex ${navLink}`}>
              GitHub
            </a>
            <Link href="/sign-in" className={navLink}>
              Sign in
            </Link>
          </nav>
        </header>

        <main>
          <section className="mx-auto grid max-w-7xl items-center gap-10 px-5 pb-14 pt-6 sm:px-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12 lg:pb-16 lg:pt-10">
            <div className="max-w-xl">
              <h1 className="font-display text-[clamp(2.4rem,4vw,3.5rem)] font-semibold leading-[1.04] text-balance">
                Design system architecture by describing it.
              </h1>
              <p className="mt-6 max-w-md text-lg leading-relaxed text-text-secondary text-pretty">
                Tell the AI architect what you&apos;re building. It sets the system out on a canvas your team edits
                together, proposes every change before it lands, and writes up the spec.
              </p>
              <div className="mt-9 flex flex-wrap items-center gap-3">
                {demoAvailable ? (
                  <>
                    <Link href="/demo" className={paperBlock}>
                      Open the live demo
                    </Link>
                    <Link href={startHref} className={outlineBlock}>
                      Start a project
                    </Link>
                  </>
                ) : (
                  <Link href={startHref} className={paperBlock}>
                    Start a project
                  </Link>
                )}
              </div>
              {demoAvailable ? (
                <p className="mt-4 text-sm text-text-muted">A real shared canvas, read-only. No account needed.</p>
              ) : null}
            </div>
            <HeroModel />
          </section>
        </main>
      </div>

      <section aria-labelledby="propose" className="border-t border-border-default">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-16 sm:px-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16 lg:py-20">
          <div className="max-w-md">
            <h2 id="propose" className="font-display text-3xl font-semibold leading-tight sm:text-[2.5rem]">
              The AI proposes. You set it down.
            </h2>
            <p className="mt-5 leading-relaxed text-text-secondary">
              Ask for an edit in plain English: add a cache, split a service, drop a queue. The architect plans it as
              structured steps, checks them against the diagram, and holds the result above the board, so your team
              sees exactly what would change before anything does.
            </p>
            <p className="mt-4 leading-relaxed text-text-secondary">
              Apply it, discard it, or undo it later. A version is saved before every change.
            </p>
          </div>
          <ProposalBench />
        </div>
      </section>

      <section aria-labelledby="together" className={`border-t border-border-default ${styles.mat}`}>
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-16 sm:px-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16 lg:py-20">
          <PresenceBoard />
          <div className="max-w-md lg:order-last">
            <h2 id="together" className="font-display text-3xl font-semibold leading-tight sm:text-[2.5rem]">
              One board. Everyone at it.
            </h2>
            <p className="mt-5 leading-relaxed text-text-secondary">
              Teammates see each other&apos;s cursors and every edit as it happens, the AI&apos;s included. Invite
              people as editors or viewers; viewers can look, follow along and export, but the board stays as you
              left it.
            </p>
          </div>
        </div>
      </section>

      <section aria-labelledby="record" className="border-t border-border-default">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-16 sm:px-8 lg:grid-cols-2 lg:gap-16 lg:py-20">
          <div>
            <h2 id="record" className="font-display text-3xl font-semibold leading-tight sm:text-[2.5rem]">
              Every state kept. Every decision written up.
            </h2>
            <p className="mt-5 max-w-md leading-relaxed text-text-secondary">
              The board autosaves while you work, and you can name the versions that matter. When the design
              settles, generate a Markdown spec from the diagram and the conversation that shaped it, or export
              the diagram as PNG, SVG or Mermaid.
            </p>
            <VersionLedger />
          </div>
          <SpecSheet />
        </div>
      </section>

      <section aria-labelledby="parts" className="border-t border-border-default">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-16 sm:px-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-16 lg:py-20">
          <div className="max-w-sm">
            <h2 id="parts" className="font-display text-3xl font-semibold leading-tight">
              Parts list
            </h2>
            <p className="mt-5 leading-relaxed text-text-secondary">
              How it&apos;s built, for the curious. The architecture notes go further.
            </p>
            <a href={`${REPO_URL}/blob/main/ARCHITECTURE.md`} className={`mt-6 ${outlineBlock}`}>
              Read the architecture notes
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
          <dl className={`text-sm ${styles.ledger}`}>
            {PARTS.map(([part, detail]) => (
              <div key={part} className="grid gap-1 py-4 sm:grid-cols-[11rem_1fr] sm:gap-6">
                <dt className="font-medium text-text-primary">{part}</dt>
                <dd className="leading-relaxed text-text-secondary">{detail}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className={`border-t border-border-default ${styles.mat}`}>
        <div className="mx-auto flex max-w-7xl flex-col items-start gap-8 px-5 py-16 sm:px-8 lg:flex-row lg:items-end lg:justify-between lg:py-20">
          <p className="max-w-2xl font-display text-[clamp(2rem,4.4vw,3.4rem)] font-semibold leading-[1.05] text-balance">
            Describe the first piece. The board will take it from there.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href={startHref} className={paperBlock}>
              Start a project
            </Link>
            {demoAvailable ? (
              <Link href="/demo" className={outlineBlock}>
                Open the live demo
              </Link>
            ) : null}
          </div>
        </div>
      </section>

      <footer className="border-t border-border-default">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-text-muted sm:px-8">
          <span className="flex items-center gap-2.5">
            <BrandGlyph className="h-5 w-5" />
            Built by Aditya Khetawat
          </span>
          <a href={REPO_URL} className="hover:text-text-primary">
            Source on GitHub
          </a>
        </div>
      </footer>
    </div>
  )
}

const PARTS: [string, string][] = [
  ["Canvas", "React Flow on Next.js. Liveblocks keeps every board in sync as a CRDT, with presence, cursors and per-person undo."],
  ["AI architect", "Gemini plans each change as tool calls in a durable Trigger.dev job. The plan is validated against the graph and laid out before anyone sees it."],
  ["Proposals", "Changes to existing work are stored as a proposal and drawn as ghost pieces; applying one saves a version first and lands as a single undoable step."],
  ["History", "Versions live in Postgres. The server reads the board itself, so a version can't be forged from the browser."],
  ["Access", "Clerk sign-in. Owners, editors and viewers; viewers get a read-only realtime token, so the server enforces it, not just the UI."],
  ["Output", "Markdown specs, plus PNG, editable vector SVG and Mermaid export, and Mermaid import."],
]

/* Fragments of the real interface, drawn statically. */

function ProposalBench() {
  return (
    <div className="relative" aria-hidden="true">
      <div className={`overflow-hidden rounded-xl border border-border-default ${styles.mat}`}>
        <div className="relative h-64 sm:h-72">
          <Block className="left-[8%] top-[18%] w-[8.75rem] text-center" color={NODE_COLORS[1]} label="User Service" />
          <Block className="left-[8%] top-[62%] w-[8.75rem] text-center" color={NODE_COLORS[0]} label="User DB" />
          <div className="absolute left-[calc(8%+4.375rem)] top-[34%] h-[28%] w-px bg-text-primary/40" />
          <div className="absolute right-[6%] top-[18%] w-[7.75rem] translate-y-[-10px] rounded-lg text-center sm:right-[14%] border border-diff-add bg-diff-add/15 px-5 py-3 text-sm font-medium shadow-[inset_1px_1px_0_rgba(255,255,255,.28)] backdrop-blur-[3px] [filter:drop-shadow(12px_22px_14px_rgba(0,0,0,.42))]" style={{ color: NODE_COLORS[4].text }}>
            Redis cache
          </div>
          <div className="absolute left-[calc(8%+8.75rem)] right-[calc(6%+7.75rem)] top-[calc(18%+1.4rem-5px)] h-px border-t border-dashed border-diff-add sm:right-[calc(14%+7.75rem)]" />
        </div>
      </div>
      <div className="relative mt-3 ml-auto max-w-sm rounded-xl sm:-mt-14 border border-diff-add/45 bg-bg-elevated p-4 shadow-[var(--shadow-panel)] sm:-mr-4">
        <p className="text-sm font-medium text-text-primary">Proposed changes</p>
        <p className="mt-1 text-sm text-text-secondary">Put a Redis cache in front of the user database, with a read-through path for misses.</p>
        <p className="mt-2 flex gap-3 text-xs">
          <span className="text-diff-add">1 added</span>
          <span className="text-text-secondary">2 links</span>
        </p>
        <div className="mt-3 flex gap-2">
          <span className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-accent-primary px-3 py-1.5 text-xs font-semibold text-bg-base">
            <Check className="h-3.5 w-3.5" />
            Apply changes
          </span>
          <span className="rounded-md border border-border-subtle px-3 py-1.5 text-xs text-text-secondary">Discard</span>
        </div>
      </div>
    </div>
  )
}

function Block({ className, color, label }: { className: string; color: { fill: string; text: string }; label: string }) {
  return (
    <div
      className={`absolute rounded-lg border border-white/10 px-5 py-3 text-sm font-medium [filter:drop-shadow(5px_9px_8px_rgba(0,0,0,.5))] ${className}`}
      style={{ background: color.fill, color: color.text }}
    >
      {label}
    </div>
  )
}

function PresenceBoard() {
  return (
    <div className="relative h-72 overflow-hidden rounded-xl border border-border-default bg-bg-base/40 sm:h-80" aria-hidden="true">
      <Block className="left-[10%] top-[16%]" color={NODE_COLORS[1]} label="Order Service" />
      <Block className="left-[52%] top-[44%]" color={NODE_COLORS[3]} label="Payments Queue" />
      <Block className="left-[18%] top-[66%]" color={NODE_COLORS[7]} label="Orders DB" />
      <Cursor className="left-[38%] top-[30%]" color={NODE_COLORS[7].text} name="Priya" />
      <Cursor className="left-[70%] top-[70%]" color={NODE_COLORS[2].text} name="Marco" />
      <Cursor className="left-[30%] top-[52%]" color="var(--color-text-primary)" name="ArchFlow AI" thinking />
    </div>
  )
}

function Cursor({ className, color, name, thinking = false }: { className: string; color: string; name: string; thinking?: boolean }) {
  return (
    <div className={`absolute ${className}`}>
      <svg width="16" height="20" viewBox="0 0 16 20" fill="none">
        <path d="M1 1L14 8.5L8 10.5L5.5 17L1 1Z" style={{ fill: color }} stroke="var(--color-bg-base)" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
      <span className="mt-0.5 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium text-bg-base" style={{ background: color }}>
        {name}
        {thinking ? <span className="text-[10px] opacity-75">thinking</span> : null}
      </span>
    </div>
  )
}

function VersionLedger() {
  const rows: [string, string, string][] = [
    ["Before AI: add a Redis cache", "14:32", "ArchFlow AI"],
    ["Launch review", "14:05", "Priya"],
    ["Autosave", "13:51", ""],
  ]
  return (
    <div className="mt-10 max-w-md rounded-xl border border-border-default bg-bg-surface" aria-hidden="true">
      <p className="border-b border-border-default px-4 py-3 text-sm font-medium text-text-primary">Version history</p>
      <ul className={`px-4 ${styles.ledger}`}>
        {rows.map(([label, time, who]) => (
          <li key={label} className="flex items-baseline gap-3 py-2.5 text-sm">
            <span className="min-w-0 flex-1 truncate text-text-primary">{label}</span>
            {who ? <span className="text-xs text-text-muted">{who}</span> : null}
            <span className="text-xs tabular-nums text-text-muted">{time}</span>
          </li>
        ))}
      </ul>
      <p className="flex items-center gap-1.5 border-t border-border-default px-4 py-2.5 text-xs text-text-muted">
        <Undo2 className="h-3 w-3" />
        Restore any version for everyone, then undo it if you change your mind.
      </p>
    </div>
  )
}

function SpecSheet() {
  return (
    <div className="relative lg:pt-6" aria-hidden="true">
      <div className={`relative rotate-[0.6deg] rounded-sm px-7 pb-8 pt-9 ${styles.sheet}`}>
        <span className={`absolute left-1/2 top-3 h-3 w-3 -translate-x-1/2 rounded-full ${styles.pin}`} />
        <p className="font-display text-lg font-semibold">URL Shortener Technical Specification</p>
        <p className={`mt-1 text-xs ${styles.sheetMeta}`}>url-shortener-spec-2026-12-01-1405.md</p>
        <div className="mt-5 space-y-3 text-sm leading-relaxed">
          <p className="font-semibold">Data flow</p>
          <p className={styles.sheetBody}>
            Reads hit Redis first. On a miss, the Redirect Service loads the mapping from PostgreSQL and repopulates
            the cache with a 24-hour TTL.
          </p>
          <p className="font-semibold">Key considerations</p>
          <ul className={`list-disc space-y-1 pl-4 ${styles.sheetBody}`}>
            <li>Short codes are generated server-side to avoid collisions.</li>
            <li>Click events are published asynchronously, off the redirect path.</li>
          </ul>
        </div>
      </div>
    </div>
  )
}
