import type { Metadata } from "next"

// Editor home's tab title. The template keeps project pages as "<name> · ArchFlow AI".
export const metadata: Metadata = {
  title: { default: "Your boards · ArchFlow AI", template: "%s · ArchFlow AI" },
}

export default function EditorLayout({ children }: { children: React.ReactNode }) {
  return children
}
