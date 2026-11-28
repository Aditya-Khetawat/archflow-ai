import { auth } from "@clerk/nextjs/server"
import { redirect } from "next/navigation"
import { LandingPage } from "@/components/landing/landing-page"
import { getDemoProjectId } from "@/lib/demo"

export default async function Home() {
  const { userId } = await auth()
  if (userId) redirect("/editor")

  return <LandingPage demoAvailable={getDemoProjectId() !== null} />
}
