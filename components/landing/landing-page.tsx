import Link from "next/link"
import { Bot, FileText, Undo2 } from "lucide-react"
import { BrandMark } from "@/components/brand-mark"
import { HeroDiagram } from "@/components/landing/hero-diagram"
import { NODE_COLORS } from "@/types/canvas"

const REPO_URL = "https://github.com/Aditya-Khetawat/archflow-ai"

const primaryCta =
  "inline-flex items-center justify-center rounded-xl bg-accent-primary px-5 py-2.5 text-sm font-semibold text-bg-base transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary"
const secondaryCta =
  "inline-flex items-center justify-center rounded-xl border border-border-subtle px-5 py-2.5 text-sm font-medium text-text-primary transition-colors hover:bg-bg-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary"

export function LandingPage({ demoAvailable }: { demoAvailable: boolean }) {
  return (
    <div className="min-h-dvh bg-bg-base text-text-primary">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <BrandMark />
        <nav className="flex items-center gap-1 sm:gap-2">
          <a href={REPO_URL} className="rounded-lg px-3 py-1.5 text-sm text-text-secondary transition-colors hover:text-text-primary">
            GitHub
          </a>
          <Link href="/sign-in" className="rounded-lg px-3 py-1.5 text-sm text-text-secondary transition-colors hover:text-text-primary">
            Sign in
          </Link>
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-10 sm:px-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-16 lg:pt-16">
          <div className="max-w-xl">
            <h1 className="text-[clamp(2.25rem,5vw,3.75rem)] font-semibold leading-[1.05] tracking-[-0.035em]">
              Design system architecture by describing it.
            </h1>
            <p className="mt-6 text-lg leading-relaxed text-text-secondary">
              Tell the AI architect what you&apos;re building. It lays the system out on a canvas your team edits
              together in real time, and turns the result into a technical spec.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              {demoAvailable ? (
                <>
                  <Link href="/demo" className={primaryCta}>
                    View live demo
                  </Link>
                  <Link href="/sign-up" className={secondaryCta}>
                    Start a project
                  </Link>
                </>
              ) : (
                <Link href="/sign-up" className={primaryCta}>
                  Start a project
                </Link>
              )}
            </div>
            {demoAvailable && (
              <p className="mt-4 text-sm text-text-muted">The demo opens a real shared canvas, read-only, no account needed.</p>
            )}
          </div>
          <HeroDiagram />
        </section>

        <section className="border-t border-border-default">
          <div className="mx-auto flex max-w-6xl flex-col gap-20 px-5 py-20 sm:px-8 lg:gap-24 lg:py-28">
            <Capability
              title="Ask for a change. Keep the ones you like."
              body="Describe an edit in plain English: add a cache, split a service, drop a queue. The architect plans it against your current diagram and applies it in one step. If it isn't right, one click puts the canvas back."
            >
              <ArchitectFragment />
            </Capability>

            <Capability
              title="One canvas, everyone on it."
              body="Teammates see each other's cursors and every edit as it happens, including the AI's. Shapes, labels and connections stay in sync without anyone saving or refreshing."
              reverse
            >
              <CursorsFragment />
            </Capability>

            <Capability
              title="From diagram to spec."
              body="Generate a Markdown technical spec from the canvas and the conversation that shaped it: components, data flow, technology choices and trade-offs. Every version is kept with the project."
            >
              <SpecFragment />
            </Capability>
          </div>
        </section>

        <section className="border-t border-border-default">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-20 sm:px-8 lg:grid-cols-2 lg:py-24">
            <div>
              <h2 className="text-2xl font-semibold tracking-[-0.02em]">How it&apos;s built</h2>
              <p className="mt-4 max-w-lg leading-relaxed text-text-secondary">
                Next.js and React Flow on the front end; Liveblocks keeps the canvas in sync as a CRDT. AI runs are
                durable Trigger.dev jobs where Gemini plans changes as tool calls, which are validated against the
                graph before anything is written. Postgres holds ownership and sharing; every route checks access first.
              </p>
            </div>
            <div className="flex flex-col justify-end gap-3 lg:items-end">
              <a href={`${REPO_URL}/blob/main/ARCHITECTURE.md`} className={secondaryCta}>
                Read the architecture notes
              </a>
              <a href={REPO_URL} className="text-sm text-text-muted underline-offset-4 hover:text-text-primary hover:underline">
                Source on GitHub
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border-default">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-text-muted sm:px-8">
          <span>Built by Aditya Khetawat</span>
          <Link href={demoAvailable ? "/demo" : "/sign-up"} className="hover:text-text-primary">
            {demoAvailable ? "Open the demo" : "Start a project"}
          </Link>
        </div>
      </footer>
    </div>
  )
}

function Capability({
  title,
  body,
  reverse = false,
  children,
}: {
  title: string
  body: string
  reverse?: boolean
  children: React.ReactNode
}) {
  return (
    <div className="grid items-center gap-8 lg:grid-cols-2 lg:gap-16">
      <div className={reverse ? "lg:order-2" : undefined}>
        <h2 className="text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">{title}</h2>
        <p className="mt-4 max-w-md leading-relaxed text-text-secondary">{body}</p>
      </div>
      <div className={reverse ? "lg:order-1" : undefined}>{children}</div>
    </div>
  )
}

/* Fragments of the real interface, drawn statically. */

function ArchitectFragment() {
  return (
    <div className="ml-auto flex max-w-md flex-col gap-3 rounded-3xl border border-border-default bg-bg-surface p-5" aria-hidden="true">
      <p className="ml-10 rounded-2xl rounded-br-sm bg-accent-chat px-4 py-2.5 text-sm font-medium text-bg-base">
        Put a Redis cache in front of the user database
      </p>
      <div className="flex gap-2">
        <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-accent-ai/15">
          <Bot className="h-3 w-3 text-accent-ai-text" />
        </span>
        <p className="rounded-2xl rounded-bl-sm border border-border-subtle bg-bg-elevated px-4 py-2.5 text-sm text-accent-ai-text">
          Added Redis between the User Service and User DB, with a read-through path for cache misses.
        </p>
      </div>
      <span className="flex items-center gap-1.5 self-end rounded-lg px-2.5 py-1 text-xs text-text-muted ring-1 ring-border-default">
        <Undo2 className="h-3 w-3" />
        Undo last AI change
      </span>
    </div>
  )
}

function CursorsFragment() {
  return (
    <div className="relative h-56 overflow-hidden rounded-3xl border border-border-default bg-bg-base [background-image:radial-gradient(var(--color-border-default)_1px,transparent_1px)] [background-size:20px_20px]" aria-hidden="true">
      <div className="absolute left-[12%] top-[22%] rounded-xl border border-white/10 px-5 py-3 text-sm font-medium" style={{ background: NODE_COLORS[1].fill, color: NODE_COLORS[1].text }}>
        Order Service
      </div>
      <div className="absolute bottom-[20%] right-[12%] rounded-xl border border-white/10 px-5 py-3 text-sm font-medium" style={{ background: NODE_COLORS[3].fill, color: NODE_COLORS[3].text }}>
        Payments Queue
      </div>
      <Cursor className="left-[44%] top-[34%]" color={NODE_COLORS[7].text} name="Priya" />
      <Cursor className="bottom-[34%] left-[30%]" color={NODE_COLORS[2].text} name="Marco" />
    </div>
  )
}

function Cursor({ className, color, name }: { className: string; color: string; name: string }) {
  return (
    <div className={`absolute ${className}`}>
      <svg width="16" height="20" viewBox="0 0 16 20" fill="none">
        <path d="M1 1L14 8.5L8 10.5L5.5 17L1 1Z" fill={color} stroke="white" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
      <span className="mt-0.5 inline-block rounded px-1.5 py-0.5 text-xs font-medium text-bg-base" style={{ background: color }}>
        {name}
      </span>
    </div>
  )
}

function SpecFragment() {
  return (
    <div className="ml-auto max-w-md rounded-3xl border border-border-default bg-bg-surface" aria-hidden="true">
      <div className="flex items-center gap-2 border-b border-border-default px-5 py-3 text-sm text-text-muted">
        <FileText className="h-4 w-4" />
        Technical spec
      </div>
      <div className="space-y-3 px-5 py-4 text-sm leading-relaxed">
        <p className="font-semibold text-text-primary">Data flow</p>
        <p className="text-text-secondary">
          Reads hit Redis first. On a miss, the Redirect Service loads the mapping from PostgreSQL and repopulates the
          cache with a 24-hour TTL.
        </p>
        <p className="font-semibold text-text-primary">Key considerations</p>
        <ul className="list-disc space-y-1 pl-4 text-text-secondary">
          <li>Short codes are generated server-side to avoid collisions.</li>
          <li>Click events are published asynchronously, off the redirect path.</li>
        </ul>
      </div>
    </div>
  )
}
