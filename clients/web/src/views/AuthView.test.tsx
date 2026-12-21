import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '../context/useAuth'
import { makeStoredAuth } from '../test/fixtures'
import { jsonResponse, renderWithQuery } from '../test/render'
import { AuthView } from './AuthView'

// The plan strip beside the form loads prices; give it an empty list so it stays quiet.
beforeEach(() => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({ detectedCountry: 'EG', detectionSource: 'unknown', plans: [] }))
})

function renderAuthView(overrides: Partial<AuthContextValue> = {}) {
  const value: AuthContextValue = {
    auth: null,
    user: null,
    isAuthenticated: false,
    expiredNotice: null,
    clearExpiredNotice: vi.fn(),
    forceAutoExpireLogout: vi.fn(),
    login: vi.fn().mockResolvedValue(makeStoredAuth()),
    registerLab: vi.fn().mockResolvedValue(makeStoredAuth()),
    logout: vi.fn(),
    refreshMe: vi.fn(),
    switchLab: vi.fn(),
    ...overrides,
  }
  renderWithQuery(
    <AuthContext.Provider value={value}>
      <AuthView lang="en" theme="light" onToggleLang={vi.fn()} onToggleTheme={vi.fn()} />
    </AuthContext.Provider>,
  )
  return value
}

async function fillLogin(email: string, password: string) {
  const user = userEvent.setup()
  const emailBox = screen.getByRole('textbox', { name: 'Email or doctor mobile' })
  const passwordBox = screen.getByLabelText('Password')
  await user.clear(emailBox)
  await user.type(emailBox, email)
  await user.clear(passwordBox)
  await user.type(passwordBox, password)
  return user
}

describe('AuthView sign-in', () => {
  it('signs in with what the user typed', async () => {
    const auth = renderAuthView()
    const user = await fillLogin('tech@lab.eg', 'secret-1')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(auth.login).toHaveBeenCalledWith('tech@lab.eg', 'secret-1')
  })

  it('shows the server error when sign-in fails', async () => {
    renderAuthView({ login: vi.fn().mockRejectedValue(new Error('Wrong email or password')) })
    const user = await fillLogin('tech@lab.eg', 'bad')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong email or password')
  })

  it('disables the button while signing in, so it cannot be sent twice', async () => {
    renderAuthView({ login: vi.fn().mockReturnValue(new Promise(() => {})) })
    const user = await fillLogin('tech@lab.eg', 'secret-1')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(screen.getByRole('button', { name: 'Signing in...' })).toBeDisabled()
  })

  it('can show the typed password', async () => {
    renderAuthView()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Show password' }))
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'text')
  })

  it('shows the subscription-expired notice and lets the user close it', async () => {
    const auth = renderAuthView({ expiredNotice: 'Your plan ended' })
    expect(screen.getByText('Your plan ended')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(auth.clearExpiredNotice).toHaveBeenCalled()
  })
})

describe('AuthView registration', () => {
  it('refuses to register before the terms are accepted', async () => {
    const auth = renderAuthView()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Register your lab for free' }))
    const form = screen.getByRole('button', { name: 'Create lab account' }).closest('form')
    // Submit straight to the handler: the browser's required-field check would stop it first.
    if (form) fireEvent.submit(form)
    expect(await screen.findByRole('alert')).toHaveTextContent('accept the Terms')
    expect(auth.registerLab).not.toHaveBeenCalled()
  })
})
