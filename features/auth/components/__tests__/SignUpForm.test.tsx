import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { clerkError, fakeSignUp, finalizeNavigates, pending, type FakeSignUp } from './clerkFakes'

const mocks = vi.hoisted(() => ({
  signUp: null as unknown,
  replace: vi.fn(),
  push: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}))
vi.mock('@clerk/nextjs', () => ({
  useSignUp: () => ({ signUp: mocks.signUp, errors: {}, fetchStatus: 'idle' }),
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: mocks.replace, push: mocks.push }) }))
vi.mock('sonner', () => ({ toast: mocks.toast }))

import { SignUpForm } from '../SignUpForm'

let signUp: FakeSignUp

beforeEach(() => {
  vi.clearAllMocks()
  signUp = fakeSignUp()
  mocks.signUp = signUp
})

const destination = '/listings/new'
const PASSWORD = 'correct horse battery staple'

async function fillDetails(user: UserEvent, { first = 'Ada', last = 'Lovelace' } = {}) {
  if (first) await user.type(screen.getByLabelText(/first name/i), first)
  if (last) await user.type(screen.getByLabelText(/last name/i), last)
  await user.type(screen.getByLabelText(/email address/i), 'ada@example.com')
  await user.type(screen.getByLabelText(/^password$/i), PASSWORD)
}

const submit = (user: UserEvent) => user.click(screen.getByRole('button', { name: /create account/i }))

/** Makes `signUp.password` leave the sign-up waiting for the email to be verified. */
function needsEmailVerification() {
  signUp.password.mockImplementation(async () => {
    signUp.status = 'missing_requirements'
    signUp.emailAddress = 'ada@example.com'
    signUp.unverifiedFields = ['email_address']
    return { error: null }
  })
}

describe('SignUpForm: details', () => {
  it('has a heading, optional names, email, password with its hint, captcha and a link to sign in', () => {
    const { container } = render(<SignUpForm redirectUrl={destination} />)
    expect(screen.getByRole('heading', { level: 1, name: /create your account/i })).toBeInTheDocument()
    expect(screen.getByLabelText(/first name/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/last name/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/email address/i)).toHaveAttribute('type', 'email')
    expect(screen.getByLabelText(/^password$/i)).toHaveAttribute('autocomplete', 'new-password')
    expect(screen.getByText('At least 15 characters')).toBeInTheDocument()
    expect(container.querySelector('#clerk-captcha')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /sign in/i })).toHaveAttribute(
      'href',
      '/login?redirect_url=%2Flistings%2Fnew',
    )
  })

  it('starts Google sign-up, returning through the SSO callback to the destination', async () => {
    const user = userEvent.setup()
    signUp.sso.mockImplementation(pending)
    render(<SignUpForm redirectUrl={destination} />)
    await user.click(screen.getByRole('button', { name: /continue with google/i }))
    expect(signUp.sso).toHaveBeenCalledWith({
      strategy: 'oauth_google',
      redirectUrl: destination,
      redirectCallbackUrl: '/sso-callback?redirect_url=%2Flistings%2Fnew',
    })
    expect(screen.getByRole('button', { name: /redirecting to google/i })).toBeDisabled()
    expect(screen.getByRole('button', { name: /create account/i })).toBeDisabled()
  })

  it('checks the email and the password length', async () => {
    const user = userEvent.setup()
    render(<SignUpForm redirectUrl={destination} />)
    await user.type(screen.getByLabelText(/^password$/i), 'too short')
    await submit(user)
    expect(await screen.findByText('Enter your email address.')).toBeInTheDocument()
    expect(screen.getByText('Use at least 15 characters.')).toBeInTheDocument()
    expect(signUp.password).not.toHaveBeenCalled()
  })

  it('creates the account, verifies the email with a code and goes to the destination', async () => {
    const user = userEvent.setup()
    needsEmailVerification()
    signUp.verifications.verifyEmailCode.mockImplementation(async () => {
      signUp.status = 'complete'
      return { error: null }
    })
    finalizeNavigates(signUp)
    render(<SignUpForm redirectUrl={destination} />)
    await fillDetails(user)
    await submit(user)

    expect(signUp.password).toHaveBeenCalledWith({
      emailAddress: 'ada@example.com',
      password: PASSWORD,
      firstName: 'Ada',
      lastName: 'Lovelace',
    })
    expect(await screen.findByRole('heading', { level: 1, name: /check your email/i })).toBeInTheDocument()
    expect(signUp.verifications.sendEmailCode).toHaveBeenCalledTimes(1)
    expect(screen.getByText(/ada@example\.com/)).toBeInTheDocument()

    await user.type(screen.getByLabelText(/verification code/i), '112233')
    await user.click(screen.getByRole('button', { name: /^continue$/i }))
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith(destination))
    expect(signUp.verifications.verifyEmailCode).toHaveBeenCalledWith({ code: '112233' })
    expect(signUp.finalize).toHaveBeenCalledWith({ navigate: expect.any(Function) })
  })

  it('leaves out names that were not given', async () => {
    const user = userEvent.setup()
    needsEmailVerification()
    render(<SignUpForm redirectUrl={destination} />)
    await fillDetails(user, { first: '', last: '' })
    await submit(user)
    await waitFor(() =>
      expect(signUp.password).toHaveBeenCalledWith({ emailAddress: 'ada@example.com', password: PASSWORD }),
    )
  })

  it('finishes straight away when no verification is needed', async () => {
    const user = userEvent.setup()
    signUp.password.mockImplementation(async () => {
      signUp.status = 'complete'
      return { error: null }
    })
    finalizeNavigates(signUp)
    render(<SignUpForm redirectUrl={destination} />)
    await fillDetails(user)
    await submit(user)
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith(destination))
    expect(signUp.verifications.sendEmailCode).not.toHaveBeenCalled()
  })

  it('disables the form while creating the account', async () => {
    const user = userEvent.setup()
    signUp.password.mockImplementation(pending)
    render(<SignUpForm redirectUrl={destination} />)
    await fillDetails(user)
    await submit(user)
    expect(await screen.findByRole('button', { name: /creating account/i })).toBeDisabled()
    expect(screen.getByRole('button', { name: /continue with google/i })).toBeDisabled()
  })

  it('says when the email already has an account', async () => {
    const user = userEvent.setup()
    signUp.password.mockResolvedValue({ error: clerkError('form_identifier_exists', 'email_address') })
    render(<SignUpForm redirectUrl={destination} />)
    await fillDetails(user)
    await submit(user)
    expect(await screen.findByText(/already exists/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/email address/i)).toHaveAttribute('aria-invalid', 'true')
  })

  it('rejects a breached password on the password field', async () => {
    const user = userEvent.setup()
    signUp.password.mockResolvedValue({ error: clerkError('form_password_pwned', 'password') })
    render(<SignUpForm redirectUrl={destination} />)
    await fillDetails(user)
    await submit(user)
    expect(await screen.findByText(/data breach/i)).toBeInTheDocument()
  })

  it('shows rate limiting as a form error', async () => {
    const user = userEvent.setup()
    signUp.password.mockResolvedValue({ error: clerkError('too_many_requests', undefined, 429) })
    render(<SignUpForm redirectUrl={destination} />)
    await fillDetails(user)
    await submit(user)
    expect(await screen.findByRole('alert')).toHaveTextContent(/too many attempts/i)
  })

  it("explains sign-up requirements it can't collect", async () => {
    const user = userEvent.setup()
    signUp.password.mockImplementation(async () => {
      signUp.status = 'missing_requirements'
      signUp.unverifiedFields = []
      return { error: null }
    })
    render(<SignUpForm redirectUrl={destination} />)
    await fillDetails(user)
    await submit(user)
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn.t finish creating your account/i)
  })
})

describe('SignUpForm: verification', () => {
  async function reachCode(user: UserEvent) {
    needsEmailVerification()
    render(<SignUpForm redirectUrl={destination} />)
    await fillDetails(user)
    await submit(user)
    return screen.findByLabelText(/verification code/i)
  }

  it('shows an expired code under the field', async () => {
    const user = userEvent.setup()
    signUp.verifications.verifyEmailCode.mockResolvedValue({ error: clerkError('verification_expired', 'code') })
    await user.type(await reachCode(user), '112233')
    await user.click(screen.getByRole('button', { name: /^continue$/i }))
    expect(await screen.findByText(/that code has expired/i)).toBeInTheDocument()
    expect(signUp.finalize).not.toHaveBeenCalled()
  })

  it('goes back to the details with "use a different email"', async () => {
    const user = userEvent.setup()
    await reachCode(user)
    await user.click(screen.getByRole('button', { name: /use a different email/i }))
    expect(signUp.reset).toHaveBeenCalled()
    expect(screen.getByRole('heading', { level: 1, name: /create your account/i })).toBeInTheDocument()
  })

  it('shows a failed first send on the code step', async () => {
    const user = userEvent.setup()
    signUp.verifications.sendEmailCode.mockResolvedValue({ error: clerkError('too_many_requests', undefined, 429) })
    needsEmailVerification()
    render(<SignUpForm redirectUrl={destination} />)
    await fillDetails(user)
    await submit(user)
    expect(await screen.findByRole('alert')).toHaveTextContent(/too many attempts/i)
  })
})
