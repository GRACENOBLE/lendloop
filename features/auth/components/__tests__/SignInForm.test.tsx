import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { clerkError, fakeSignIn, finalizeNavigates, pending, type FakeSignIn } from './clerkFakes'

const mocks = vi.hoisted(() => ({
  signIn: null as unknown,
  replace: vi.fn(),
  push: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}))
vi.mock('@clerk/nextjs', () => ({
  useSignIn: () => ({ signIn: mocks.signIn, errors: {}, fetchStatus: 'idle' }),
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: mocks.replace, push: mocks.push }) }))
vi.mock('sonner', () => ({ toast: mocks.toast }))

import { SignInForm } from '../SignInForm'

let signIn: FakeSignIn

beforeEach(() => {
  vi.clearAllMocks()
  signIn = fakeSignIn()
  mocks.signIn = signIn
})

afterEach(() => {
  vi.useRealTimers()
})

const destination = '/tools/abc?bookmark=1'

/** Lets the resend cooldown tick down, one rendered second at a time. */
async function waitOutCooldown() {
  for (let second = 0; second < 30; second++) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
  }
}

async function fillCredentials(user: UserEvent, email = 'ada@example.com', password = 'correct horse battery staple') {
  await user.type(screen.getByLabelText(/email address/i), email)
  await user.type(screen.getByLabelText(/^password$/i), password)
}

const submit = (user: UserEvent) => user.click(screen.getByRole('button', { name: /^sign in$/i }))

/** Makes `signIn.password` leave the sign-in waiting for an emailed second factor. */
function needsEmailCode(status: 'needs_second_factor' | 'needs_client_trust') {
  signIn.password.mockImplementation(async () => {
    signIn.status = status
    signIn.supportedSecondFactors = [{ strategy: 'email_code', safeIdentifier: 'a**@example.com' }]
    return { error: null }
  })
}

describe('SignInForm: credentials', () => {
  it('has a heading, the email and password fields, Google and a link to sign up', () => {
    render(<SignInForm redirectUrl={destination} />)
    expect(screen.getByRole('heading', { level: 1, name: /sign in/i })).toBeInTheDocument()
    expect(screen.getByLabelText(/email address/i)).toHaveAttribute('type', 'email')
    expect(screen.getByLabelText(/^password$/i)).toHaveAttribute('type', 'password')
    expect(screen.getByRole('button', { name: /continue with google/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /forgot password/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /sign up/i })).toHaveAttribute(
      'href',
      '/register?redirect_url=%2Ftools%2Fabc%3Fbookmark%3D1',
    )
  })

  it('links to a plain /register when headed for the board', () => {
    render(<SignInForm redirectUrl="/tools" />)
    expect(screen.getByRole('link', { name: /sign up/i })).toHaveAttribute('href', '/register')
  })

  it('starts Google sign-in, returning through the SSO callback to the destination', async () => {
    const user = userEvent.setup()
    signIn.sso.mockImplementation(pending)
    render(<SignInForm redirectUrl={destination} />)
    await user.click(screen.getByRole('button', { name: /continue with google/i }))

    expect(signIn.sso).toHaveBeenCalledWith({
      strategy: 'oauth_google',
      redirectUrl: destination,
      redirectCallbackUrl: '/sso-callback?redirect_url=%2Ftools%2Fabc%3Fbookmark%3D1',
    })
    expect(screen.getByRole('button', { name: /redirecting to google/i })).toBeDisabled()
    expect(screen.getByRole('button', { name: /^sign in$/i })).toBeDisabled()
  })

  it('shows an error when Google sign-in cannot start', async () => {
    const user = userEvent.setup()
    signIn.sso.mockResolvedValue({ error: clerkError('too_many_requests', undefined, 429) })
    render(<SignInForm redirectUrl={destination} />)
    await user.click(screen.getByRole('button', { name: /continue with google/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/too many attempts/i)
    expect(screen.getByRole('button', { name: /continue with google/i })).toBeEnabled()
  })

  it('asks for the missing email and password', async () => {
    const user = userEvent.setup()
    render(<SignInForm redirectUrl={destination} />)
    await submit(user)
    expect(await screen.findByText('Enter your email address.')).toBeInTheDocument()
    expect(screen.getByText('Enter your password.')).toBeInTheDocument()
    expect(signIn.password).not.toHaveBeenCalled()
  })

  it('signs in with a password and goes to the destination', async () => {
    const user = userEvent.setup()
    signIn.password.mockImplementation(async () => {
      signIn.status = 'complete'
      return { error: null }
    })
    finalizeNavigates(signIn)
    render(<SignInForm redirectUrl={destination} />)
    await fillCredentials(user, '  ada@example.com ')
    await submit(user)

    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith(destination))
    expect(signIn.password).toHaveBeenCalledWith({
      emailAddress: 'ada@example.com',
      password: 'correct horse battery staple',
    })
    expect(signIn.finalize).toHaveBeenCalledWith({ navigate: expect.any(Function) })
  })

  it('disables the form while signing in', async () => {
    const user = userEvent.setup()
    signIn.password.mockImplementation(pending)
    render(<SignInForm redirectUrl={destination} />)
    await fillCredentials(user)
    await submit(user)
    expect(await screen.findByRole('button', { name: /signing in/i })).toBeDisabled()
    expect(screen.getByRole('button', { name: /continue with google/i })).toBeDisabled()
  })

  it("doesn't say whether the email or the password was wrong", async () => {
    const user = userEvent.setup()
    signIn.password.mockResolvedValue({ error: clerkError('form_identifier_not_found', 'identifier') })
    render(<SignInForm redirectUrl={destination} />)
    await fillCredentials(user)
    await submit(user)
    expect(await screen.findByRole('alert')).toHaveTextContent("That email and password don't match.")
    expect(signIn.finalize).not.toHaveBeenCalled()
  })

  it('shows a breached password under the password field', async () => {
    const user = userEvent.setup()
    signIn.password.mockResolvedValue({ error: clerkError('form_password_pwned', 'password') })
    render(<SignInForm redirectUrl={destination} />)
    await fillCredentials(user)
    await submit(user)
    expect(await screen.findByText(/data breach/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/^password$/i)).toHaveAttribute('aria-invalid', 'true')
  })

  it('reports finalize failures', async () => {
    const user = userEvent.setup()
    signIn.password.mockImplementation(async () => {
      signIn.status = 'complete'
      return { error: null }
    })
    signIn.finalize.mockResolvedValue({ error: new Error('network') })
    render(<SignInForm redirectUrl={destination} />)
    await fillCredentials(user)
    await submit(user)
    expect(await screen.findByRole('alert')).toHaveTextContent(/something went wrong/i)
  })

  it("explains sign-in steps it can't finish", async () => {
    const user = userEvent.setup()
    signIn.password.mockImplementation(async () => {
      signIn.status = 'needs_second_factor'
      signIn.supportedSecondFactors = [{ strategy: 'totp' }]
      return { error: null }
    })
    render(<SignInForm redirectUrl={destination} />)
    await fillCredentials(user)
    await submit(user)
    expect(await screen.findByRole('alert')).toHaveTextContent(/extra sign-in step/i)
    expect(signIn.mfa.sendEmailCode).not.toHaveBeenCalled()
  })
})

describe('SignInForm: email code step', () => {
  it.each(['needs_second_factor', 'needs_client_trust'] as const)(
    'emails a code when Clerk answers %s, then finishes with it',
    async (status) => {
      const user = userEvent.setup()
      needsEmailCode(status)
      signIn.mfa.verifyEmailCode.mockImplementation(async () => {
        signIn.status = 'complete'
        return { error: null }
      })
      finalizeNavigates(signIn)
      render(<SignInForm redirectUrl={destination} />)
      await fillCredentials(user)
      await submit(user)

      expect(await screen.findByRole('heading', { level: 1, name: /check your email/i })).toBeInTheDocument()
      expect(signIn.mfa.sendEmailCode).toHaveBeenCalledTimes(1)
      expect(screen.getByText(/a\*\*@example\.com/)).toBeInTheDocument()

      await user.type(screen.getByLabelText(/verification code/i), '123456')
      await user.click(screen.getByRole('button', { name: /^continue$/i }))

      await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith(destination))
      expect(signIn.mfa.verifyEmailCode).toHaveBeenCalledWith({ code: '123456' })
    },
  )

  it('asks for all six digits', async () => {
    const user = userEvent.setup()
    needsEmailCode('needs_second_factor')
    render(<SignInForm redirectUrl={destination} />)
    await fillCredentials(user)
    await submit(user)
    await user.type(await screen.findByLabelText(/verification code/i), '12')
    await user.click(screen.getByRole('button', { name: /^continue$/i }))
    expect(await screen.findByText('Enter the 6-digit code from the email.')).toBeInTheDocument()
    expect(signIn.mfa.verifyEmailCode).not.toHaveBeenCalled()
  })

  it('shows a wrong code under the field and keeps the step', async () => {
    const user = userEvent.setup()
    needsEmailCode('needs_second_factor')
    signIn.mfa.verifyEmailCode.mockResolvedValue({ error: clerkError('form_code_incorrect', 'code') })
    render(<SignInForm redirectUrl={destination} />)
    await fillCredentials(user)
    await submit(user)
    await user.type(await screen.findByLabelText(/verification code/i), '000000')
    await user.click(screen.getByRole('button', { name: /^continue$/i }))
    expect(await screen.findByText(/that code isn.t right/i)).toBeInTheDocument()
    expect(signIn.finalize).not.toHaveBeenCalled()
  })

  it('disables verifying while it runs', async () => {
    const user = userEvent.setup()
    needsEmailCode('needs_second_factor')
    signIn.mfa.verifyEmailCode.mockImplementation(pending)
    render(<SignInForm redirectUrl={destination} />)
    await fillCredentials(user)
    await submit(user)
    await user.type(await screen.findByLabelText(/verification code/i), '123456')
    await user.click(screen.getByRole('button', { name: /^continue$/i }))
    expect(await screen.findByRole('button', { name: /verifying/i })).toBeDisabled()
  })

  it('lets you resend the code after a cooldown', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    needsEmailCode('needs_second_factor')
    render(<SignInForm redirectUrl={destination} />)
    await fillCredentials(user)
    await submit(user)

    expect(await screen.findByRole('button', { name: /resend code in 30s/i })).toBeDisabled()
    await waitOutCooldown()
    await user.click(screen.getByRole('button', { name: /^resend code$/i }))

    expect(signIn.mfa.sendEmailCode).toHaveBeenCalledTimes(2)
    expect(mocks.toast.success).toHaveBeenCalled()
    expect(await screen.findByRole('button', { name: /resend code in 30s/i })).toBeDisabled()
  })

  it('shows a failed resend', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    needsEmailCode('needs_second_factor')
    render(<SignInForm redirectUrl={destination} />)
    await fillCredentials(user)
    await submit(user)
    await screen.findByLabelText(/verification code/i)
    signIn.mfa.sendEmailCode.mockResolvedValue({ error: clerkError('too_many_requests', undefined, 429) })
    await waitOutCooldown()
    await user.click(screen.getByRole('button', { name: /^resend code$/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/too many attempts/i)
  })

  it('goes back to the credentials with "use a different account"', async () => {
    const user = userEvent.setup()
    needsEmailCode('needs_second_factor')
    render(<SignInForm redirectUrl={destination} />)
    await fillCredentials(user)
    await submit(user)
    await user.click(await screen.findByRole('button', { name: /use a different account/i }))
    expect(signIn.reset).toHaveBeenCalled()
    expect(screen.getByRole('heading', { level: 1, name: /sign in/i })).toBeInTheDocument()
    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument()
  })

  it('picks up a sign-in left waiting for its code (e.g. after Google) and sends one on request', async () => {
    const user = userEvent.setup()
    signIn.status = 'needs_second_factor'
    signIn.supportedSecondFactors = [{ strategy: 'email_code', safeIdentifier: 'a**@example.com' }]
    render(<SignInForm redirectUrl={destination} />)

    expect(screen.getByRole('heading', { level: 1, name: /check your email/i })).toBeInTheDocument()
    expect(signIn.mfa.sendEmailCode).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: /^send code$/i }))
    expect(signIn.mfa.sendEmailCode).toHaveBeenCalledTimes(1)
  })
})

describe('SignInForm: forgot password', () => {
  async function startReset(user: UserEvent) {
    await user.type(screen.getByLabelText(/email address/i), 'ada@example.com')
    await user.click(screen.getByRole('button', { name: /forgot password/i }))
  }

  it('sends a reset code to the email, verifies it and sets a new password', async () => {
    const user = userEvent.setup()
    signIn.resetPasswordEmailCode.verifyCode.mockImplementation(async () => {
      signIn.status = 'needs_new_password'
      return { error: null }
    })
    signIn.resetPasswordEmailCode.submitPassword.mockImplementation(async () => {
      signIn.status = 'complete'
      return { error: null }
    })
    finalizeNavigates(signIn)
    render(<SignInForm redirectUrl={destination} />)
    await startReset(user)

    expect(screen.getByRole('heading', { level: 1, name: /reset your password/i })).toBeInTheDocument()
    expect(screen.getByLabelText(/email address/i)).toHaveValue('ada@example.com')
    await user.click(screen.getByRole('button', { name: /send reset code/i }))

    expect(signIn.create).toHaveBeenCalledWith({ identifier: 'ada@example.com' })
    expect(signIn.resetPasswordEmailCode.sendCode).toHaveBeenCalled()
    await user.type(await screen.findByLabelText(/verification code/i), '654321')
    await user.click(screen.getByRole('button', { name: /^continue$/i }))
    expect(signIn.resetPasswordEmailCode.verifyCode).toHaveBeenCalledWith({ code: '654321' })

    expect(await screen.findByRole('heading', { level: 1, name: /choose a new password/i })).toBeInTheDocument()
    expect(screen.getByText(/at least 15 characters/i)).toBeInTheDocument()
    await user.type(screen.getByLabelText(/new password/i), 'short')
    await user.click(screen.getByRole('button', { name: /reset password/i }))
    expect(await screen.findByText('Use at least 15 characters.')).toBeInTheDocument()
    expect(signIn.resetPasswordEmailCode.submitPassword).not.toHaveBeenCalled()

    await user.type(screen.getByLabelText(/new password/i), ' but now long enough')
    await user.click(screen.getByRole('button', { name: /reset password/i }))
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith(destination))
    expect(signIn.resetPasswordEmailCode.submitPassword).toHaveBeenCalledWith({
      password: 'short but now long enough',
    })
  })

  it('asks for a code after the reset when Clerk wants a second factor', async () => {
    const user = userEvent.setup()
    signIn.resetPasswordEmailCode.verifyCode.mockImplementation(async () => {
      signIn.status = 'needs_new_password'
      return { error: null }
    })
    signIn.resetPasswordEmailCode.submitPassword.mockImplementation(async () => {
      signIn.status = 'needs_client_trust'
      signIn.supportedSecondFactors = [{ strategy: 'email_code', safeIdentifier: 'a**@example.com' }]
      return { error: null }
    })
    render(<SignInForm redirectUrl={destination} />)
    await startReset(user)
    await user.click(screen.getByRole('button', { name: /send reset code/i }))
    await user.type(await screen.findByLabelText(/verification code/i), '654321')
    await user.click(screen.getByRole('button', { name: /^continue$/i }))
    await user.type(await screen.findByLabelText(/new password/i), 'a long enough new password')
    await user.click(screen.getByRole('button', { name: /reset password/i }))

    await waitFor(() => expect(signIn.mfa.sendEmailCode).toHaveBeenCalled())
    expect(await screen.findByRole('heading', { level: 1, name: /check your email/i })).toBeInTheDocument()
  })

  it("stays vague when the email can't be reset", async () => {
    const user = userEvent.setup()
    signIn.create.mockResolvedValue({ error: clerkError('form_identifier_not_found', 'identifier') })
    render(<SignInForm redirectUrl={destination} />)
    await startReset(user)
    await user.click(screen.getByRole('button', { name: /send reset code/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn.t send a reset code/i)
    expect(signIn.resetPasswordEmailCode.sendCode).not.toHaveBeenCalled()
  })

  it('disables sending while it runs', async () => {
    const user = userEvent.setup()
    signIn.create.mockImplementation(pending)
    render(<SignInForm redirectUrl={destination} />)
    await startReset(user)
    await user.click(screen.getByRole('button', { name: /send reset code/i }))
    expect(await screen.findByRole('button', { name: /sending/i })).toBeDisabled()
  })

  it('goes back to sign in', async () => {
    const user = userEvent.setup()
    render(<SignInForm redirectUrl={destination} />)
    await startReset(user)
    await user.click(screen.getByRole('button', { name: /back to sign in/i }))
    expect(signIn.reset).toHaveBeenCalled()
    expect(screen.getByRole('heading', { level: 1, name: /sign in/i })).toBeInTheDocument()
  })
})
