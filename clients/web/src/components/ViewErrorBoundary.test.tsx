import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ViewErrorBoundary } from './ViewErrorBoundary'

let shouldCrash = true
function Fragile({ label }: { label: string }) {
  if (shouldCrash) throw new Error('boom')
  return <p>{label}</p>
}

describe('ViewErrorBoundary', () => {
  it('shows a recovery screen instead of a blank page and recovers on "Try again"', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    shouldCrash = true
    render(
      <ViewErrorBoundary resetKey="cases">
        <Fragile label="cases list" />
      </ViewErrorBoundary>,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('This screen hit an error')

    shouldCrash = false
    await userEvent.click(screen.getByRole('button', { name: /Try again/ }))
    expect(screen.getByText('cases list')).toBeInTheDocument()
  })

  it('clears the error when the user opens another screen', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    shouldCrash = true
    const { rerender } = render(
      <ViewErrorBoundary resetKey="cases">
        <Fragile label="cases list" />
      </ViewErrorBoundary>,
    )
    expect(screen.getByRole('alert')).toBeInTheDocument()

    shouldCrash = false
    rerender(
      <ViewErrorBoundary resetKey="invoices">
        <Fragile label="invoices list" />
      </ViewErrorBoundary>,
    )
    expect(screen.getByText('invoices list')).toBeInTheDocument()
  })
})
