import { SignIn } from "@clerk/nextjs"
import { AuthShell } from "@/components/auth/auth-shell"

export default function SignInPage() {
  return (
    <AuthShell
      title="Your boards are where you left them."
      subtitle="Sign in to pick up the design, the conversation and every saved version."
    >
      <SignIn />
    </AuthShell>
  )
}
