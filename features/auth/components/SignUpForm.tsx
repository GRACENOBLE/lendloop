'use client'

import { useSignUp } from '@clerk/nextjs'
import { zodResolver } from '@hookform/resolvers/zod'
import Link from 'next/link'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { authErrors, errorSummary, type AuthErrors } from '../errors'
import { attempt, signUpNextStep } from '../flow'
import { applyAuthErrors, emailSchema, newPasswordSchema, PASSWORD_MIN } from '../forms'
import { useNavigateAfterAuth } from '../hooks/useNavigateAfterAuth'
import { authHref } from '../redirects'
import { AuthHeading, FormAlert, GoogleButton, OrDivider } from './AuthParts'
import { EmailCodeStep } from './EmailCodeStep'

export const UNSUPPORTED_SIGN_UP: AuthErrors = {
  fields: {},
  global: "We couldn't finish creating your account here. Try “Continue with Google”, or get in touch.",
}

const detailsSchema = z.object({
  firstName: z.string().trim().max(100, 'Keep it to 100 characters.'),
  lastName: z.string().trim().max(100, 'Keep it to 100 characters.'),
  emailAddress: emailSchema,
  password: newPasswordSchema,
})
type DetailsInput = z.input<typeof detailsSchema>
type DetailsValues = z.output<typeof detailsSchema>

type Step = { name: 'details' } | { name: 'verify'; codeSent: boolean; error: string | null }

/**
 * Sign-up with Clerk's signal API (`useSignUp()`): Google, or name, email and password,
 * then the emailed verification code. `redirectUrl` is where to go afterwards, already
 * made safe.
 */
export function SignUpForm({ redirectUrl }: { redirectUrl: string }) {
  const { signUp } = useSignUp()
  const navigate = useNavigateAfterAuth(redirectUrl)
  const [step, setStep] = useState<Step>({ name: 'details' })
  const [formError, setFormError] = useState<string | null>(null)
  const [googlePending, setGooglePending] = useState(false)
  const [finished, setFinished] = useState(false)
  const form = useForm<DetailsInput, unknown, DetailsValues>({
    resolver: zodResolver(detailsSchema),
    defaultValues: { firstName: '', lastName: '', emailAddress: '', password: '' },
  })

  async function finish(): Promise<AuthErrors | null> {
    const error = await attempt(() => signUp.finalize({ navigate }))
    if (error) return authErrors(error, 'sign-up')
    setFinished(true)
    return null
  }

  async function google() {
    setFormError(null)
    setGooglePending(true)
    const error = await attempt(() =>
      signUp.sso({
        strategy: 'oauth_google',
        redirectUrl,
        redirectCallbackUrl: authHref('/sso-callback', redirectUrl),
      }),
    )
    if (error) {
      setGooglePending(false)
      setFormError(errorSummary(authErrors(error, 'sign-up')))
    }
  }

  async function createAccount({ firstName, lastName, emailAddress, password }: DetailsValues): Promise<AuthErrors | null> {
    const error = await attempt(() =>
      signUp.password({
        emailAddress,
        password,
        ...(firstName ? { firstName } : {}),
        ...(lastName ? { lastName } : {}),
      }),
    )
    if (error) return authErrors(error, 'sign-up')

    switch (signUpNextStep(signUp.status, signUp.unverifiedFields)) {
      case 'complete':
        return finish()
      case 'email-code': {
        const sendError = await attempt(() => signUp.verifications.sendEmailCode())
        setStep({
          name: 'verify',
          codeSent: !sendError,
          error: sendError ? errorSummary(authErrors(sendError, 'sign-up')) : null,
        })
        return null
      }
      default:
        return UNSUPPORTED_SIGN_UP
    }
  }

  async function submit(values: DetailsValues) {
    setFormError(null)
    const errors = await createAccount(values)
    if (errors) {
      setFormError(applyAuthErrors(form.setError, errors, ['firstName', 'lastName', 'emailAddress', 'password']))
    }
  }

  if (step.name === 'verify') {
    return (
      <EmailCodeStep
        title="Check your email"
        email={signUp.emailAddress ?? form.getValues('emailAddress')}
        codeSent={step.codeSent}
        initialError={step.error}
        onSend={async () => {
          const error = await attempt(() => signUp.verifications.sendEmailCode())
          return error ? authErrors(error, 'sign-up') : null
        }}
        onVerify={async (code) => {
          const error = await attempt(() => signUp.verifications.verifyEmailCode({ code }))
          if (error) return authErrors(error, 'sign-up')
          return signUp.status === 'complete' ? finish() : UNSUPPORTED_SIGN_UP
        }}
        onBack={() => {
          void signUp.reset()
          setStep({ name: 'details' })
        }}
        backLabel="Use a different email"
      />
    )
  }

  const creating = form.formState.isSubmitting || finished
  const busy = creating || googlePending

  return (
    <div className="space-y-6">
      <AuthHeading title="Create your account">
        Join your neighbors in lending and borrowing tools. It&apos;s free.
      </AuthHeading>

      <GoogleButton onClick={google} pending={googlePending} disabled={busy} />
      <OrDivider />

      {formError && <FormAlert>{formError}</FormAlert>}

      <Form {...form}>
        <form noValidate onSubmit={form.handleSubmit(submit)} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <FormField
              control={form.control}
              name="firstName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    First name <span className="font-normal text-muted-foreground">(optional)</span>
                  </FormLabel>
                  <FormControl>
                    <Input autoComplete="given-name" className="h-10" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="lastName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    Last name <span className="font-normal text-muted-foreground">(optional)</span>
                  </FormLabel>
                  <FormControl>
                    <Input autoComplete="family-name" className="h-10" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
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
                <FormLabel>Password</FormLabel>
                <FormControl>
                  <Input type="password" autoComplete="new-password" className="h-10" {...field} />
                </FormControl>
                <FormDescription>At least {PASSWORD_MIN} characters</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          {/* Clerk renders its bot-protection challenge here when the instance turns it on. */}
          <div id="clerk-captcha" />
          <Button type="submit" className="h-10 w-full" disabled={busy}>
            {creating ? 'Creating account…' : 'Create account'}
          </Button>
        </form>
      </Form>

      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{' '}
        <Link
          href={authHref('/login', redirectUrl)}
          className="font-medium text-foreground underline-offset-4 hover:underline"
        >
          Sign in
        </Link>
      </p>
    </div>
  )
}
