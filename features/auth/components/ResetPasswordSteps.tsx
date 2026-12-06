'use client'

import { zodResolver } from '@hookform/resolvers/zod'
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
import type { AuthErrors } from '../errors'
import { applyAuthErrors, emailSchema, newPasswordSchema, PASSWORD_MIN } from '../forms'
import { AuthHeading, FormAlert } from './AuthParts'

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <Button type="button" variant="link" className="h-auto px-0 text-muted-foreground" onClick={onClick}>
      Back to sign in
    </Button>
  )
}

const resetEmailSchema = z.object({ emailAddress: emailSchema })
type ResetEmailValues = z.output<typeof resetEmailSchema>

interface ResetEmailStepProps {
  defaultEmail: string
  /** Sends the reset code; resolves the errors to show, or null once the flow has moved on. */
  onSubmit: (email: string) => Promise<AuthErrors | null>
  onBack: () => void
}

/** Forgot password, step 1: the email to send a reset code to. */
export function ResetEmailStep({ defaultEmail, onSubmit, onBack }: ResetEmailStepProps) {
  const [formError, setFormError] = useState<string | null>(null)
  const form = useForm<z.input<typeof resetEmailSchema>, unknown, ResetEmailValues>({
    resolver: zodResolver(resetEmailSchema),
    defaultValues: { emailAddress: defaultEmail },
  })

  async function submit({ emailAddress }: ResetEmailValues) {
    setFormError(null)
    const errors = await onSubmit(emailAddress)
    if (errors) setFormError(applyAuthErrors(form.setError, errors, ['emailAddress']))
  }

  const sending = form.formState.isSubmitting

  return (
    <div className="space-y-6">
      <AuthHeading title="Reset your password">
        Enter the email address you sign in with and we&apos;ll send you a code to set a new password.
      </AuthHeading>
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
          <Button type="submit" className="h-10 w-full" disabled={sending}>
            {sending ? 'Sending…' : 'Send reset code'}
          </Button>
        </form>
      </Form>
      <BackButton onClick={onBack} />
    </div>
  )
}

const newPasswordFormSchema = z.object({ password: newPasswordSchema })
type NewPasswordValues = z.output<typeof newPasswordFormSchema>

interface NewPasswordStepProps {
  /** Saves the new password; resolves the errors to show, or null once the flow has moved on. */
  onSubmit: (password: string) => Promise<AuthErrors | null>
  onBack: () => void
}

/** Forgot password, last step: the new password. */
export function NewPasswordStep({ onSubmit, onBack }: NewPasswordStepProps) {
  const [formError, setFormError] = useState<string | null>(null)
  const form = useForm<z.input<typeof newPasswordFormSchema>, unknown, NewPasswordValues>({
    resolver: zodResolver(newPasswordFormSchema),
    defaultValues: { password: '' },
  })

  async function submit({ password }: NewPasswordValues) {
    setFormError(null)
    const errors = await onSubmit(password)
    if (errors) setFormError(applyAuthErrors(form.setError, errors, ['password']))
  }

  const saving = form.formState.isSubmitting

  return (
    <div className="space-y-6">
      <AuthHeading title="Choose a new password">
        You&apos;ll be signed in with it straight away, and signed out on your other devices.
      </AuthHeading>
      {formError && <FormAlert>{formError}</FormAlert>}
      <Form {...form}>
        <form noValidate onSubmit={form.handleSubmit(submit)} className="space-y-4">
          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <FormLabel>New password</FormLabel>
                <FormControl>
                  <Input type="password" autoComplete="new-password" className="h-10" {...field} />
                </FormControl>
                <FormDescription>At least {PASSWORD_MIN} characters</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <Button type="submit" className="h-10 w-full" disabled={saving}>
            {saving ? 'Saving…' : 'Reset password'}
          </Button>
        </form>
      </Form>
      <BackButton onClick={onBack} />
    </div>
  )
}
