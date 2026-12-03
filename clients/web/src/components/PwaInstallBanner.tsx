import { DeviceMobile, DownloadSimple, Export, X } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import type { Lang } from '../i18n/translations'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

function isIosSafari(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  const isIos = /iPhone|iPad|iPod/i.test(ua)
  const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua)
  return isIos && isSafari
}

export function PwaInstallBanner({ lang, compact = false }: { lang: Lang; compact?: boolean }) {
  const isAr = lang === 'ar'
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [installed, setInstalled] = useState(() => isStandaloneMode())
  const [dismissed, setDismissed] = useState(() => sessionStorage.getItem('denterp_pwa_dismissed') === '1')
  const [iosGuideOpen, setIosGuideOpen] = useState(false)
  const showIosHint = !installed && isIosSafari()

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault()
      setDeferredPrompt(e as BeforeInstallPromptEvent)
    }
    const onInstalled = () => {
      setInstalled(true)
      setDeferredPrompt(null)
    }
    window.addEventListener('beforeinstallprompt', onBeforeInstall)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  if (installed || dismissed || (!deferredPrompt && !showIosHint)) {
    return null
  }

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt()
      const choice = await deferredPrompt.userChoice
      if (choice.outcome === 'accepted') {
        setInstalled(true)
      }
      setDeferredPrompt(null)
      return
    }
    if (showIosHint) {
      setIosGuideOpen(true)
    }
  }

  if (compact) {
    return (
      <>
        <button
          type="button"
          onClick={() => void handleInstallClick()}
          className="btn-coral inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-bold shadow-sm"
        >
          <DownloadSimple weight="bold" size={16} />
          <span>{isAr ? 'تثبيت التطبيق' : 'Install App'}</span>
        </button>
        {iosGuideOpen && <IosInstallModal isAr={isAr} onClose={() => setIosGuideOpen(false)} />}
      </>
    )
  }

  return (
    <>
      <div
        className="mb-3 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 text-xs shadow-sm"
        style={{
          backgroundColor: 'var(--bg-teal-tint)',
          borderColor: 'var(--brand-teal)',
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white"
            style={{ backgroundColor: '#303841' }}
          >
            <DeviceMobile weight="duotone" size={18} className="text-[#76ABAE]" />
          </div>
          <div className="min-w-0">
            <p className="font-extrabold" style={{ color: 'var(--brand-teal-ink)' }}>
              {isAr ? 'ثبّت تطبيق Dent ERP على موبايلك (PWA)' : 'Install Dent ERP Mobile App (PWA)'}
            </p>
            <p className="truncate text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              {isAr
                ? 'فتح فوري بشاشة كاملة كأيقونة على الشاشة الرئيسية بدون متجر تطبيقات'
                : 'Full-screen home-screen app experience — instant launch without app stores'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleInstallClick()}
            className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold"
          >
            <DownloadSimple weight="bold" size={14} />
            {isAr ? 'تثبيت الآن' : 'Install Now'}
          </button>
          <button
            type="button"
            aria-label="Dismiss install banner"
            onClick={() => {
              sessionStorage.setItem('denterp_pwa_dismissed', '1')
              setDismissed(true)
            }}
            className="btn-surface flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg"
          >
            <X weight="bold" size={13} />
          </button>
        </div>
      </div>
      {iosGuideOpen && <IosInstallModal isAr={isAr} onClose={() => setIosGuideOpen(false)} />}
    </>
  )
}

function IosInstallModal({ isAr, onClose }: { isAr: boolean; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div className="bento-card w-full max-w-sm space-y-3 p-5 text-xs" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold">
            {isAr ? 'تثبيت Dent ERP على الآيفون (iOS)' : 'Install Dent ERP on iPhone (iOS)'}
          </h3>
          <button type="button" onClick={onClose} className="btn-surface flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg">
            <X weight="bold" size={13} />
          </button>
        </div>
        <ol className="space-y-2 leading-6" style={{ color: 'var(--ink-secondary)' }}>
          <li className="flex items-center gap-2">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#76ABAE] font-bold text-white">1</span>
            <span>
              {isAr ? 'اضغط على أيقونة المشاركة (Share) أسفل متصفح Safari' : 'Tap the Share button at the bottom of Safari'}{' '}
              <Export weight="bold" size={14} className="inline text-[#76ABAE]" />
            </span>
          </li>
          <li className="flex items-center gap-2">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#76ABAE] font-bold text-white">2</span>
            <span>
              {isAr ? 'اختر "إضافة إلى الشاشة الرئيسية" (Add to Home Screen)' : 'Select "Add to Home Screen"'}
            </span>
          </li>
          <li className="flex items-center gap-2">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#76ABAE] font-bold text-white">3</span>
            <span>
              {isAr ? 'اضغط "إضافة" — هتلاقي أيقونة Dent ERP على موبايلك فوراً!' : 'Tap "Add" — Dent ERP opens full-screen like a native app!'}
            </span>
          </li>
        </ol>
        <button type="button" onClick={onClose} className="btn-primary w-full cursor-pointer rounded-xl py-2 font-bold">
          {isAr ? 'تمام' : 'Got it'}
        </button>
      </div>
    </div>
  )
}
