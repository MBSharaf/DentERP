import '@fontsource/ibm-plex-sans-arabic/400.css'
import '@fontsource/ibm-plex-sans-arabic/500.css'
import '@fontsource/ibm-plex-sans-arabic/600.css'
import '@fontsource/ibm-plex-sans-arabic/700.css'
import '@fontsource-variable/jetbrains-mono'
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { extractApiError } from './api/client'
import { AppErrorBoundary } from './components/AppErrorBoundary'
import { MUTATION_ERROR_EVENT, MutationErrorToast } from './components/MutationErrorToast'
import { AuthProvider } from './context/AuthContext.tsx'
import './index.css'
import { initMonitoring } from './lib/monitoring'

initMonitoring()

const queryClient = new QueryClient({
  // Any mutation without its own onError still tells the user it failed.
  mutationCache: new MutationCache({
    onError: (error, _vars, _ctx, mutation) => {
      if (mutation.options.onError) return
      const fallbacks: Record<string, string> = {
        ar: 'تعذر حفظ العملية. حاول مرة أخرى.',
        fr: "L'action n'a pas pu être enregistrée. Réessayez.",
      }
      const fallback = fallbacks[document.documentElement.lang] ?? 'The action could not be saved. Please try again.'
      window.dispatchEvent(new CustomEvent(MUTATION_ERROR_EVENT, { detail: extractApiError(error, fallback) }))
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
})

// Register PWA Service Worker for full-screen mobile installation & fast shell caching
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const base = import.meta.env.BASE_URL || '/'
    navigator.serviceWorker.register(`${base}sw.js`, { scope: base }).catch(() => {
      // Non-fatal in restricted or insecure contexts
    })
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <App />
          <MutationErrorToast />
        </AuthProvider>
      </QueryClientProvider>
    </AppErrorBoundary>
  </StrictMode>,
)
