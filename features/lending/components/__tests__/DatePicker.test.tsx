import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Label } from '@/components/ui/label'
import { DatePicker } from '../DatePicker'

const day = (iso: string) => document.querySelector<HTMLButtonElement>(`[data-day="${iso}"]:not([data-outside]) button`)!

function renderPicker(props: Partial<Parameters<typeof DatePicker>[0]> = {}) {
  const onChange = vi.fn()
  render(
    <>
      <Label htmlFor="when">When</Label>
      <DatePicker id="when" value="2026-03-10" onChange={onChange} {...props} />
    </>,
  )
  return { onChange, trigger: screen.getByLabelText('When') }
}

describe('DatePicker', () => {
  it('is a button named by its label, showing the date in words', () => {
    const { trigger } = renderPicker()
    expect(trigger.tagName).toBe('BUTTON')
    expect(trigger).toHaveTextContent('Mar 10, 2026')
    expect(trigger).toHaveAttribute('aria-haspopup', 'dialog')
  })

  it("opens a calendar on the chosen date's month, with that day selected", async () => {
    const { trigger } = renderPicker()
    await userEvent.click(trigger)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(day('2026-03-10')).toHaveAttribute('data-selected-single', 'true')
  })

  it('sends the picked day as YYYY-MM-DD and closes', async () => {
    const { trigger, onChange } = renderPicker()
    await userEvent.click(trigger)
    await userEvent.click(day('2026-03-14'))
    expect(onChange).toHaveBeenCalledWith('2026-03-14')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('disables days before min and after max', async () => {
    const { trigger } = renderPicker({ min: '2026-03-05', max: '2026-03-20' })
    await userEvent.click(trigger)
    expect(day('2026-03-04')).toBeDisabled()
    expect(day('2026-03-05')).toBeEnabled()
    expect(day('2026-03-20')).toBeEnabled()
    expect(day('2026-03-21')).toBeDisabled()
  })

  it('takes classes for its trigger and marks it invalid', () => {
    const { trigger } = renderPicker({ className: 'bg-background', 'aria-invalid': true })
    expect(trigger).toHaveClass('bg-background')
    expect(trigger).toHaveAttribute('aria-invalid', 'true')
  })
})
