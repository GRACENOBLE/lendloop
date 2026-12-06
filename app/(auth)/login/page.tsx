import { auth } from '@clerk/nextjs/server'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { SignInForm } from '@/features/auth/components/SignInForm'
import { destinationFrom } from '@/features/auth/server'

export const metadata: Metadata = { title: 'Sign in · LendLoop' }

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const destination = await destinationFrom(searchParams)
  const { userId } = await auth()
  if (userId) redirect(destination)
  return <SignInForm redirectUrl={destination} />
}
