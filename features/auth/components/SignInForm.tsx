'use client'

import { useSignIn } from '@clerk/nextjs'
import { zodResolver } from '@hookform/resolvers/zod'
import Link from 'next/link'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { authErrors, errorSummary, type AuthErrors } from '../errors'
import { attempt, signInNextStep } from '../flow'
import { applyAuthErrors, emailSchema } from '../forms'
import { useNavigateAfterAuth } from '../hooks/useNavigateAfterAuth'
import { authHref } from '../redirects'
import { AuthHeading, FormAlert, GoogleButton, OrDivider } from './AuthParts'
import { EmailCodeStep } from './EmailCodeStep'
import { NewPasswordStep, ResetEmailStep } from './ResetPasswordSteps'

export const UNSUPPORTED_SIGN_IN: AuthErrors = {
  fields: {},
  global:
    "This account needs an extra sign-in step that LendLoop doesn't support yet. Try “Continue with Google”, or get in touch.",
}

type Step =
  | { name: 'credentials' }
  | { name: 'second-factor'; codeSent: boolean; error?: string | null }
  | { name: 'reset-email' }
  | { name: 'reset-code' }
  | { name: 'reset-password' }

/**
 * Sign-in with Clerk's signal API (`useSignIn()`): Google, or email and password, then an
 * emailed code when Clerk asks for a second factor or a new device check, plus the
 * forgot-password steps. `redirectUrl` is where to go afterwards, already made safe.
 */
export function SignInForm({ redirectUrl }: { redirectUrl: string }) {
  const { signIn } = useSignIn()
  const navigate = useNavigateAfterAuth(redirectUrl)
  const [chosenStep, setStep] = useState<Step | null>(null)
  const [email, setEmail] = useState('')
  const [finished, setFinished] = useState(false)

  // A sign-in can arrive here already waiting for its code, e.g. from the SSO callback.
  const step: Step =
    chosenStep ??
    (signInNextStep(signIn.status, signIn.supportedSecondFactors) === 'email-code'
      ? { name: 'second-factor', codeSent: false }
      : { name: 'credentials' })

  async function finish(): Promise<AuthErrors | null> {
    const error = await attempt(() => signIn.finalize({ navigate }))
    if (error) return authErrors(error, 'sign-in')
    setFinished(true)
    return null
  }

  /** After a step succeeds: finish, or email the code Clerk wants. */
  async function continueSignIn(): Promise<AuthErrors | null> {
    switch (signInNextStep(signIn.status, signIn.supportedSecondFactors)) {
      case 'complete':
        return finish()
      case 'email-code': {
        const error = await attempt(() => signIn.mfa.sendEmailCode())
        setStep({
          name: 'second-factor',
          codeSent: !error,
          error: error ? errorSummary(authErrors(error, 'sign-in')) : null,
        })
        return null
      }
      default:
        return UNSUPPORTED_SIGN_IN
    }
  }

  function startOver() {
    void signIn.reset()
    setStep({ name: 'credentials' })
  }

  if (step.name === 'second-factor') {
    const factor = signIn.supportedSecondFactors.find((f) => f.strategy === 'email_code')
    return (
      <EmailCodeStep
        title="Check your email"
        email={factor && 'safeIdentifier' in factor ? factor.safeIdentifier : signIn.identifier}
        codeSent={step.codeSent}
        initialError={step.error}
        onSend={async () => {
          const error = await attempt(() => signIn.mfa.sendEmailCode())
          return error ? authErrors(error, 'sign-in') : null
        }}
        onVerify={async (code) => {
          const error = await attempt(() => signIn.mfa.verifyEmailCode({ code }))
          if (error) return authErrors(error, 'sign-in')
          return signIn.status === 'complete' ? finish() : UNSUPPORTED_SIGN_IN
        }}
        onBack={startOver}
        backLabel="Use a different account"
      />
    )
  }

  if (step.name === 'reset-email') {
    return (
      <ResetEmailStep
        defaultEmail={email}
        onBack={startOver}
        onSubmit={async (emailAddress) => {
          setEmail(emailAddress)
          let error = await attempt(() => signIn.create({ identifier: emailAddress }))
          if (!error) error = await attempt(() => signIn.resetPasswordEmailCode.sendCode())
          if (error) return authErrors(error, 'reset')
          setStep({ name: 'reset-code' })
          return null
        }}
      />
    )
  }

  if (step.name === 'reset-code') {
    return (
      <EmailCodeStep
        title="Check your email"
        email={email}
        codeSent
        onSend={async () => {
          const error = await attempt(() => signIn.resetPasswordEmailCode.sendCode())
          return error ? authErrors(error, 'reset') : null
        }}
        onVerify={async (code) => {
          const error = await attempt(() => signIn.resetPasswordEmailCode.verifyCode({ code }))
          if (error) return authErrors(error, 'reset')
          if (signIn.status !== 'needs_new_password') return continueSignIn()
          setStep({ name: 'reset-password' })
          return null
        }}
        onBack={startOver}
        backLabel="Back to sign in"
      />
    )
  }

  if (step.name === 'reset-password') {
    return (
      <NewPasswordStep
        onBack={startOver}
        onSubmit={async (password) => {
          const error = await attempt(() => signIn.resetPasswordEmailCode.submitPassword({ password }))
          if (error) return authErrors(error, 'reset')
          return continueSignIn()
        }}
      />
    )
  }

  return (
    <CredentialsStep
      redirectUrl={redirectUrl}
      defaultEmail={email}
      finished={finished}
      onGoogle={async () => {
        const error = await attempt(() =>
          signIn.sso({
            strategy: 'oauth_google',
            redirectUrl,
            redirectCallbackUrl: authHref('/sso-callback', redirectUrl),
          }),
        )
        return error ? authErrors(error, 'sign-in') : null
      }}
      onSubmit={async ({ emailAddress, password }) => {
        setStep({ name: 'credentials' }) // stay here while Clerk's status changes underneath
        setEmail(emailAddress)
        const error = await attempt(() => signIn.password({ emailAddress, password }))
        if (error) return authErrors(error, 'sign-in')
        return continueSignIn()
      }}
      onForgot={(currentEmail) => {
        setEmail(currentEmail.trim())
        setStep({ name: 'reset-email' })
      }}
    />
  )
}

const credentialsSchema = z.object({
  emailAddress: emailSchema,
  password: z.string().min(1, 'Enter your password.'),
})
type CredentialsInput = z.input<typeof credentialsSchema>
type CredentialsValues = z.output<typeof credentialsSchema>

interface CredentialsStepProps {
  redirectUrl: string
  defaultEmail: string
  /** The sign-in is done and the page is navigating away. */
  finished: boolean
  /** Starts Google sign-in; resolves errors if it couldn't start (otherwise the page redirects). */
  onGoogle: () => Promise<AuthErrors | null>
  onSubmit: (values: CredentialsValues) => Promise<AuthErrors | null>
  onForgot: (email: string) => void
}

function CredentialsStep({ redirectUrl, defaultEmail, finished, onGoogle, onSubmit, onForgot }: CredentialsStepProps) {
  const [formError, setFormError] = useState<string | null>(null)
  const [googlePending, setGooglePending] = useState(false)
  const form = useForm<CredentialsInput, unknown, CredentialsValues>({
    resolver: zodResolver(credentialsSchema),
    defaultValues: { emailAddress: defaultEmail, password: '' },
  })

  async function google() {
    setFormError(null)
    setGooglePending(true)
    const errors = await onGoogle()
    if (errors) {
      setGooglePending(false)
      setFormError(errorSummary(errors))
    }
  }

  async function submit(values: CredentialsValues) {
    setFormError(null)
    const errors = await onSubmit(values)
    if (errors) setFormError(applyAuthErrors(form.setError, errors, ['emailAddress', 'password']))
  }

  const signingIn = form.formState.isSubmitting || finished
  const busy = signingIn || googlePending

  return (
    <div className="space-y-6">
      <AuthHeading title="Sign in to LendLoop">Welcome back. Your neighbors&apos; tools are waiting.</AuthHeading>

      <GoogleButton onClick={google} pending={googlePending} disabled={busy} />
      <OrDivider />

      {formError && <FormAlert>{formError}</FormAlert>}

      <Form {...form}>
        <form noValidate onSubmit={form.handleSubmit(submit)} className="space-y-4">
          <FormField
            control={form.control}
            name="emailAddress"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Email address</FormLabel>
                <FormControl>
                  <Input type="email" autoComplete="email" placeholder="you@example.com" className="h-10" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <div className="flex items-center justify-between gap-4">
                  <FormLabel>Password</FormLabel>
                  <Button
                    type="button"
                    variant="link"
                    className="h-auto px-0 text-xs text-muted-foreground hover:text-foreground"
                    onClick={() => onForgot(form.getValues('emailAddress'))}
                  >
                    Forgot password?
                  </Button>
                </div>
                <FormControl>
                  <Input type="password" autoComplete="current-password" className="h-10" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <Button type="submit" className="h-10 w-full" disabled={busy}>
            {signingIn ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>
      </Form>

      <p className="text-center text-sm text-muted-foreground">
        New to LendLoop?{' '}
        <Link
          href={authHref('/register', redirectUrl)}
          className="font-medium text-foreground underline-offset-4 hover:underline"
        >
          Sign up
        </Link>
      </p>
    </div>
  )
}
