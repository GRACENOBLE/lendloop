'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import type { AuthErrors } from '../errors'
import { applyAuthErrors, codeSchema } from '../forms'
import { AuthHeading, FormAlert } from './AuthParts'

/** Seconds before another code can be requested. */
export const RESEND_SECONDS = 30

const codeFormSchema = z.object({ code: codeSchema })
type CodeValues = z.output<typeof codeFormSchema>

interface EmailCodeStepProps {
  title: string
  /** Where the code went (Clerk may mask it), for the description. */
  email: string | null
  /** False when resuming a flow whose code hasn't been sent yet: the first send is the user's. */
  codeSent: boolean
  /** Checks the code; resolves the errors to show, or null once the flow has moved on. */
  onVerify: (code: string) => Promise<AuthErrors | null>
  /** Sends (another) code; resolves the errors to show, or null. */
  onSend: () => Promise<AuthErrors | null>
  onBack: () => void
  backLabel: string
  /** A message to show on arrival, e.g. a failed first send. */
  initialError?: string | null
}

/** "Check your email": a 6-digit code field, resend with a cooldown, and a way back. */
export function EmailCodeStep({
  title,
  email,
  codeSent,
  onVerify,
  onSend,
  onBack,
  backLabel,
  initialError = null,
}: EmailCodeStepProps) {
  const [sent, setSent] = useState(codeSent)
  const [cooldown, setCooldown] = useState(codeSent ? RESEND_SECONDS : 0)
  const [sending, setSending] = useState(false)
  const [formError, setFormError] = useState<string | null>(initialError)
  const form = useForm<z.input<typeof codeFormSchema>, unknown, CodeValues>({
    resolver: zodResolver(codeFormSchema),
    defaultValues: { code: '' },
  })

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown((seconds) => seconds - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  async function onSubmit({ code }: CodeValues) {
    setFormError(null)
    const errors = await onVerify(code)
    if (errors) setFormError(applyAuthErrors(form.setError, errors, ['code']))
  }

  async function send() {
    setFormError(null)
    setSending(true)
    const errors = await onSend()
    setSending(false)
    if (errors) {
      setFormError(applyAuthErrors(form.setError, errors, ['code']))
      return
    }
    if (sent) toast.success(email ? `We sent a new code to ${email}.` : 'We sent a new code.')
    setSent(true)
    setCooldown(RESEND_SECONDS)
  }

  const verifying = form.formState.isSubmitting
  const to = email ? <span className="font-medium text-foreground">{email}</span> : 'your email address'

  return (
    <div className="space-y-6">
      <AuthHeading title={title}>
        {sent ? (
          <>We sent a 6-digit code to {to}. Enter it below to continue.</>
        ) : (
          <>To confirm it&apos;s you, we&apos;ll email a 6-digit code to {to}.</>
        )}
      </AuthHeading>

      {formError && <FormAlert>{formError}</FormAlert>}

      <Form {...form}>
        <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <FormField
            control={form.control}
            name="code"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Verification code</FormLabel>
                <FormControl>
                  <Input
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="123456"
                    className="h-10 text-center font-mono text-lg tracking-[0.5em]"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <Button type="submit" className="h-10 w-full" disabled={verifying}>
            {verifying ? 'Verifying…' : 'Continue'}
          </Button>
        </form>
      </Form>

      <div className="flex items-center justify-between gap-4 text-sm">
        <Button type="button" variant="link" className="h-auto px-0 text-muted-foreground" onClick={onBack}>
          {backLabel}
        </Button>
        <Button
          type="button"
          variant="link"
          className="h-auto px-0"
          onClick={send}
          disabled={sending || cooldown > 0 || verifying}
        >
          {sending ? 'Sending…' : cooldown > 0 ? `Resend code in ${cooldown}s` : sent ? 'Resend code' : 'Send code'}
        </Button>
      </div>
    </div>
  )
}
