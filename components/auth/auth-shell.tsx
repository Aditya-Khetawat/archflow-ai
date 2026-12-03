import { BrandMark } from "@/components/brand-mark"
import { HeroModel } from "@/components/landing/hero-model"
import styles from "@/components/landing/landing.module.css"

/** Sign-in and sign-up: the lit baseboard on one side, the form on the other. */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh bg-bg-base">
      <div className={`hidden w-[55%] flex-col border-r border-border-default lg:flex ${styles.matLit}`}>
        <div className="px-12 pt-10">
          <BrandMark />
        </div>
        <div className="flex flex-1 flex-col justify-center gap-10 px-12 py-12">
          <div className="max-w-md">
            <h1 className="font-display text-[2.6rem] font-semibold leading-[1.05] text-balance">{title}</h1>
            <p className="mt-4 leading-relaxed text-text-secondary">{subtitle}</p>
          </div>
          <div className="max-w-2xl">
            <HeroModel />
          </div>
        </div>
      </div>

      {/* p-4 on phones: Clerk's card is ~335px wide, so p-6 overflowed a 375px screen. */}
      <div className="flex min-w-0 flex-1 flex-col items-center justify-center gap-8 p-4 sm:p-10">
        <div className="lg:hidden">
          <BrandMark />
        </div>
        {children}
      </div>
    </main>
  )
}
