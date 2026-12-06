import { AuthShell } from '@/features/auth/components/AuthShell'

/** Sign-in, sign-up and the SSO callback share the split-screen shell. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <AuthShell>{children}</AuthShell>
}
