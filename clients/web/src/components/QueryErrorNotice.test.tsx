import { useQuery } from '@tanstack/react-query'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderWithQuery } from '../test/render'
import { QueryErrorNotice } from './QueryErrorNotice'

function Screen({ load }: { load: () => Promise<string> }) {
  const query = useQuery({ queryKey: ['screen-data'], queryFn: load })
  return (
    <>
      <QueryErrorNotice lang="en" />
      <p>{query.data ?? 'nothing yet'}</p>
    </>
  )
}

describe('QueryErrorNotice', () => {
  it('stays hidden while the data loads fine', async () => {
    renderWithQuery(<Screen load={() => Promise.resolve('cases')} />)
    expect(await screen.findByText('cases')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('tells the user when data failed and retries it', async () => {
    const load = vi.fn<() => Promise<string>>().mockRejectedValueOnce(new Error('offline')).mockResolvedValue('cases')
    renderWithQuery(<Screen load={load} />)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('did not load')

    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    expect(screen.getByText('cases')).toBeInTheDocument()
  })
})
