import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
const reloadPage = vi.hoisted(() => vi.fn())
// The real one reloads the window, which jsdom can't do.
vi.mock('@/components/common/ReloadButton', () => ({
  ReloadButton: () => (
    <button type="button" onClick={reloadPage}>
      Try again
    </button>
  ),
}))

const captureException = vi.hoisted(() => vi.fn())
vi.mock('@sentry/nextjs', () => ({ captureException }))
const posthogCaptureException = vi.hoisted(() => vi.fn())
vi.mock('posthog-js', () => ({ default: { captureException: posthogCaptureException } }))

import ErrorPage from '../error'
import GlobalError from '../global-error'

describe('ErrorPage', () => {
  it('reports the error to Sentry', () => {
    const error = new Error('Boom')
    render(<ErrorPage error={error} reset={vi.fn()} />)
    expect(captureException).toHaveBeenCalledWith(error)
  })

  it('renders a friendly error heading', () => {
    const error = new Error('Something went wrong')
    const reset = vi.fn()
    render(<ErrorPage error={error} reset={reset} />)
    expect(screen.getByRole('heading')).toBeInTheDocument()
  })

  it('renders the error message in a paragraph', () => {
    const error = new Error('Network connection lost')
    const reset = vi.fn()
    render(<ErrorPage error={error} reset={reset} />)
    expect(screen.getByText(/network connection lost/i)).toBeInTheDocument()
  })

  it('reloads the whole page on Try again, rather than calling reset', async () => {
    const user = userEvent.setup()
    const error = new Error('Boom')
    const reset = vi.fn()
    render(<ErrorPage error={error} reset={reset} />)
    await user.click(screen.getByRole('button', { name: /try again/i }))
    expect(reloadPage).toHaveBeenCalledTimes(1)
    expect(reset).not.toHaveBeenCalled()
  })

  it('shows the digest when present', () => {
    const error = Object.assign(new Error('Boom'), { digest: 'abc-123' })
    const reset = vi.fn()
    render(<ErrorPage error={error} reset={reset} />)
    expect(screen.getByText(/abc-123/)).toBeInTheDocument()
  })

  it('does not render digest text when digest is absent', () => {
    const error = new Error('Boom')
    const reset = vi.fn()
    render(<ErrorPage error={error} reset={reset} />)
    expect(screen.queryByTestId('error-digest')).not.toBeInTheDocument()
  })
})

describe('GlobalError', () => {
  it('reports the error to Sentry', () => {
    const error = new Error('Root layout failed')
    // GlobalError renders its own <html>; render it into the document directly.
    render(<GlobalError error={error} reset={vi.fn()} />, { container: document })
    expect(captureException).toHaveBeenCalledWith(error)
  })

  it('reports to Sentry only, not PostHog as well', () => {
    render(<GlobalError error={new Error('Root layout failed')} reset={vi.fn()} />, { container: document })
    expect(posthogCaptureException).not.toHaveBeenCalled()
  })
})
