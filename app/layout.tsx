import type { Metadata } from "next"
import { Archivo, Geist, Geist_Mono } from "next/font/google"
import { ClerkProvider } from "@clerk/nextjs"
import { dark } from "@clerk/ui/themes"
import "./globals.css"
import { Toaster } from "@/components/ui/toaster"

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
})

// Display lettering: Archivo at expanded widths, like the stamped labels on a model.
const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  axes: ["wdth"],
})

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
})

const description =
  "Design system architecture by describing it. An AI architect lays out your system on a canvas your team edits together in real time."

// Absolute URLs for link previews: Vercel provides the production domain, locally the dev server.
const siteUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : "http://localhost:3000"

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "ArchFlow AI", template: "%s · ArchFlow AI" },
  description,
  openGraph: { title: "ArchFlow AI", description, type: "website", siteName: "ArchFlow AI" },
  twitter: { card: "summary_large_image", title: "ArchFlow AI", description },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <ClerkProvider
      // Renders per request so Clerk's scripts carry the CSP nonce set in proxy.ts.
      dynamic
      appearance={{
        theme: dark,
        variables: {
          colorBackground: "var(--color-bg-surface)",
          colorNeutral: "var(--color-text-primary)",
          colorPrimary: "var(--color-accent-primary)",
          colorPrimaryForeground: "var(--color-bg-base)",
          colorForeground: "var(--color-text-primary)",
          // Clerk otherwise derives muted text as 65% foreground, below AA on the card footer.
          colorMutedForeground: "var(--color-text-muted)",
          colorInput: "var(--color-bg-elevated)",
          colorInputForeground: "var(--color-text-primary)",
          colorDanger: "var(--color-state-error)",
          colorSuccess: "var(--color-state-success)",
          colorWarning: "var(--color-state-warning)",
          borderRadius: "var(--radius)",
          fontFamily: "var(--font-geist-sans)",
        },
        elements: {
          headerTitle: { fontFamily: "var(--font-display)", fontStretch: "118%", letterSpacing: "-0.02em" },
          cardBox: { boxShadow: "var(--shadow-panel)", border: "1px solid var(--color-border-default)" },
        },
      }}
      localization={{
        signIn: {
          start: { title: "Sign in to ArchFlow AI", subtitle: "Pick up your boards where you left them." },
        },
        signUp: {
          start: { title: "Create your ArchFlow AI account", subtitle: "Your first board is one prompt away." },
        },
      }}
    >
      <html
        lang="en"
        className={`${geistSans.variable} ${geistMono.variable} ${archivo.variable} h-full antialiased`}
      >
        <body className="min-h-full flex flex-col">
          {children}
          <Toaster />
        </body>
      </html>
    </ClerkProvider>
  )
}
