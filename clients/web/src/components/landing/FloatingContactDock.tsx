import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { pickLang } from '../../api/enums'
import type { Lang } from '../../i18n/translations'
import { ArrowUp, WhatsappLogo } from '../icons'

/** Scroll depth (px) after which the back-to-top button appears. */
const SHOW_TOP_AFTER_PX = 640
/** Seconds between two attention wobbles of the WhatsApp button. */
const WOBBLE_EVERY_S = 6
/** Perspective (px) that gives the WhatsApp coin its depth. */
const DOCK_PERSPECTIVE_PX = 600

const TOP_BUTTON_DROP_PX = 12
const TOP_BUTTON_HIDDEN_SCALE = 0.8
const SPRING_STIFFNESS = 380
const SPRING_DAMPING = 26
/** Tilt keyframes (deg) and bob keyframes (px) of one attention wobble. */
const WOBBLE_TILT_Y = [0, -18, 14, -8, 0]
const WOBBLE_TILT_X = [0, 10, -6, 4, 0]
const WOBBLE_BOB_Y = [0, -4, 0, -2, 0]
const WOBBLE_S = 1.4
const HOVER_TILT_DEG = 14
const HOVER_SCALE = 1.08
const TAP_SCALE = 0.94

const TOP_BUTTON_HIDDEN = { opacity: 0, y: TOP_BUTTON_DROP_PX, scale: TOP_BUTTON_HIDDEN_SCALE }
const TOP_BUTTON_SHOWN = { opacity: 1, y: 0, scale: 1 }
const SNAPPY_SPRING = { type: 'spring', stiffness: SPRING_STIFFNESS, damping: SPRING_DAMPING } as const
const COIN_WOBBLE = { rotateY: WOBBLE_TILT_Y, rotateX: WOBBLE_TILT_X, y: WOBBLE_BOB_Y }
const COIN_WOBBLE_TIMING = { duration: WOBBLE_S, ease: 'easeInOut', repeat: Infinity, repeatDelay: WOBBLE_EVERY_S } as const
const COIN_HOVER = { rotateX: HOVER_TILT_DEG, rotateY: -HOVER_TILT_DEG, scale: HOVER_SCALE }
const COIN_TAP = { scale: TAP_SCALE }

interface FloatingContactDockProps {
  lang: Lang
  whatsappHref: string
}

/**
 * Bottom-end dock on the marketing page: a raised, tilting WhatsApp button and,
 * once the visitor has scrolled, a back-to-top button stacked above it.
 */
export function FloatingContactDock({ lang, whatsappHref }: FloatingContactDockProps) {
  const reduceMotion = useReducedMotion()
  const [showTop, setShowTop] = useState(false)

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > SHOW_TOP_AFTER_PX)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const toTop = () => window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' })

  return (
    <div className="fixed bottom-5 end-5 z-40 flex flex-col items-center gap-3" style={{ perspective: DOCK_PERSPECTIVE_PX }}>
      <AnimatePresence>
        {showTop && (
          <motion.button
            key="to-top"
            type="button"
            onClick={toTop}
            aria-label={pickLang(lang, 'ارجع لأول الصفحة', 'Back to top', 'Retour en haut')}
            initial={TOP_BUTTON_HIDDEN}
            animate={TOP_BUTTON_SHOWN}
            exit={TOP_BUTTON_HIDDEN}
            transition={SNAPPY_SPRING}
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border shadow-lg transition-colors hover:border-teal"
            style={{
              background: 'var(--bg-surface-solid)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink-primary)',
            }}
          >
            <ArrowUp size={18} />
          </motion.button>
        )}
      </AnimatePresence>

      <motion.a
        href={whatsappHref}
        target="_blank"
        rel="noopener"
        aria-label={pickLang(lang, 'كلّمنا على واتساب', 'Chat with Denttag on WhatsApp', 'Contacter Denttag sur WhatsApp')}
        className="group relative block h-14 w-14"
        style={{ transformStyle: 'preserve-3d' }}
        animate={reduceMotion ? undefined : COIN_WOBBLE}
        transition={COIN_WOBBLE_TIMING}
        whileHover={reduceMotion ? undefined : COIN_HOVER}
        whileTap={COIN_TAP}
      >
        {/* Pulse ring behind the coin */}
        {!reduceMotion && (
          <span
            aria-hidden="true"
            className="absolute inset-0 animate-ping rounded-full opacity-30"
            style={{ background: '#25D366', animationDuration: '2.4s' }}
          />
        )}
        {/* Coin edge: a darker disc pushed back in Z gives the button thickness */}
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-full"
          style={{ background: '#0F6B36', transform: 'translateZ(-6px) translateY(4px)' }}
        />
        {/* Coin face */}
        <span
          className="absolute inset-0 flex items-center justify-center rounded-full text-white"
          style={{
            background: 'radial-gradient(circle at 32% 28%, #4BE38A 0%, #1FAF5A 46%, #15803D 100%)',
            boxShadow: '0 14px 28px -10px rgba(21, 128, 61, 0.65), inset 0 2px 0 rgba(255,255,255,0.35)',
            transform: 'translateZ(6px)',
          }}
        >
          <WhatsappLogo size={28} />
        </span>
        {/* Label slides out on hover (desktop only) */}
        <span
          className="pointer-events-none absolute end-full top-1/2 me-3 hidden -translate-y-1/2 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold opacity-0 shadow-md transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 sm:block"
          style={{ background: 'var(--tooltip-bg)', color: 'var(--tooltip-fg)' }}
        >
          {pickLang(lang, 'اسألنا على واتساب', 'Ask us on WhatsApp', 'Écrivez-nous sur WhatsApp')}
        </span>
      </motion.a>
    </div>
  )
}
