import { SignUp } from "@clerk/nextjs"
import { AuthShell } from "@/components/auth/auth-shell"

export default function SignUpPage() {
  return (
    <AuthShell
      title="Describe a system. Watch it get built."
      subtitle="Create an account to start a board, invite your team, and let the AI architect propose the first pieces."
    >
      <SignUp />
    </AuthShell>
  )
}
