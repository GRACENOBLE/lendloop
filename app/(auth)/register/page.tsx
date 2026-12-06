import { auth } from '@clerk/nextjs/server'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { SignUpForm } from '@/features/auth/components/SignUpForm'
import { destinationFrom } from '@/features/auth/server'

export const metadata: Metadata = { title: 'Create your account · LendLoop' }

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const destination = await destinationFrom(searchParams)
  const { userId } = await auth()
  if (userId) redirect(destination)
  return <SignUpForm redirectUrl={destination} />
}
