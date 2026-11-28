import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { connection } from "next/server"
import { DemoClient } from "@/components/demo/demo-client"
import { getDemoProjectId } from "@/lib/demo"
import { prisma } from "@/lib/prisma"

export const metadata: Metadata = {
  title: "Live demo · ArchFlow AI",
  description: "A read-only architecture designed with ArchFlow AI's collaborative canvas and AI architect.",
}

export default async function DemoPage() {
  // Render per request: the demo project is configured at runtime, not baked in at build.
  await connection()
  const demoId = getDemoProjectId()
  if (!demoId) notFound()

  const project = await prisma.project.findUnique({ where: { id: demoId }, select: { name: true } })
  if (!project) notFound()

  return <DemoClient roomId={demoId} projectName={project.name} />
}
