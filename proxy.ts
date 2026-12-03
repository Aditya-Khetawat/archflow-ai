import { NextResponse } from "next/server"
import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server"

const signInUrl = process.env.NEXT_PUBLIC_CLERK_SIGN_IN_URL ?? "/sign-in"
const signUpUrl = process.env.NEXT_PUBLIC_CLERK_SIGN_UP_URL ?? "/sign-up"

const isPublicRoute = createRouteMatcher([
  `${signInUrl}(.*)`,
  `${signUpUrl}(.*)`,
  "/", // landing page
  "/demo", // read-only public demo
  // Generated icons and link-preview images: crawlers fetch them signed out.
  "/opengraph-image(.*)",
  "/apple-icon(.*)",
  "/icon(.*)",
  // Checks project access itself and serves read-only demo tokens to signed-out visitors.
  "/api/liveblocks-auth",
])

const isApiRoute = createRouteMatcher(["/api/(.*)"])

/**
 * Content Security Policy, generated per request by Clerk. `strict` adds a fresh
 * nonce and 'strict-dynamic' to script-src, so only scripts the server rendered
 * (and the ones they load) can run; Next.js and ClerkProvider pick the nonce up
 * from the request header. Clerk supplies its own origins; these are the rest.
 * Styles stay 'unsafe-inline': React Flow and Clerk set inline style attributes.
 */
const contentSecurityPolicy = {
  strict: true,
  directives: {
    "connect-src": [
      // Liveblocks: realtime canvas, presence and chat.
      "https://api.liveblocks.io",
      "wss://api.liveblocks.io",
      // Trigger.dev: live status of AI runs.
      "https://api.trigger.dev",
    ],
    // Exports render the diagram through data: and blob: images.
    "img-src": ["data:", "blob:"],
    "font-src": ["self", "data:"],
    "object-src": ["none"],
    "base-uri": ["self"],
    "frame-ancestors": ["none"],
  },
}

export const proxy = clerkMiddleware(
  async (auth, request) => {
    if (isPublicRoute(request)) return
    // API clients get the same JSON 401 the routes return, not Clerk's HTML
    // not-found rewrite, so an expired session surfaces as a clear error.
    // Every route also checks access itself.
    if (isApiRoute(request)) {
      const { userId } = await auth()
      if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
      return
    }
    await auth.protect()
  },
  { contentSecurityPolicy }
)

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
}
