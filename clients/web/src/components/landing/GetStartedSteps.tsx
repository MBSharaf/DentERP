import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useScroll, useSpring } from 'framer-motion'
import { useRef, useState } from 'react'
import { pickLang } from '../../api/enums'
import type { Lang } from '../../i18n/translations'
import { CheckCircle } from '../icons'

const LINE_STIFFNESS = 120
const LINE_DAMPING = 30
const LINE_MASS = 0.5
/** A step lights up slightly before the line fully reaches its centre. */
const REACH_EARLY = 0.04
const NODE_POP_SCALE = 1.18
const NODE_POP_S = 0.35
const TICKET_START_SCALE = 1.6
const TICKET_START_TILT_DEG = -12
const TICKET_REST_TILT_DEG = -3
const TICKET_STIFFNESS = 420
const TICKET_DAMPING = 18

const LINE_SPRING = { stiffness: LINE_STIFFNESS, damping: LINE_DAMPING, mass: LINE_MASS }
const NODE_POP = { scale: [1, NODE_POP_SCALE, 1] }
const NODE_POP_TIMING = { duration: NODE_POP_S }
const TICKET_FROM = { opacity: 0, scale: TICKET_START_SCALE, rotate: TICKET_START_TILT_DEG }
const TICKET_TO = { opacity: 1, scale: 1, rotate: TICKET_REST_TILT_DEG }
const TICKET_SPRING = { type: 'spring', stiffness: TICKET_STIFFNESS, damping: TICKET_DAMPING } as const

interface GetStartedStepsProps {
  lang: Lang
}

/**
 * "From sign-up to your first case in 4 steps". A line draws itself as the visitor scrolls,
 * each step lights up when the line reaches it, and the first case ticket stamps in at the end.
 */
export function GetStartedSteps({ lang }: GetStartedStepsProps) {
  const t = (ar: string, en: string, fr: string) => pickLang(lang, ar, en, fr)
  const reduceMotion = useReducedMotion()
  const isRtl = lang === 'ar'
  const ref = useRef<HTMLDivElement>(null)

  const steps = [
    {
      title: t('سجّل معملك', 'Register your lab', 'Inscrivez votre labo'),
      desc: t(
        'اكتب بيانات معملك، وبعد موافقة فريق دنت تاج تبدأ تجربتك المجانية على طول.',
        'Enter your lab details. Your free trial starts as soon as the Denttag team approves you.',
        'Saisissez vos informations. L’essai gratuit démarre dès la validation par l’équipe Denttag.',
      ),
    },
    {
      title: t('اضبط أقسامك ومساراتك', 'Set up your workflows', 'Configurez vos workflows'),
      desc: t(
        'ابدأ بالقوالب الجاهزة أو فصّل أقسامك وخدماتك وصلاحيات فريقك.',
        'Start from the ready templates or shape your departments, services and team permissions.',
        'Partez des modèles prêts ou adaptez départements, services et droits.',
      ),
    },
    {
      title: t('ضيف أطباءك وفريقك', 'Add your doctors and team', 'Ajoutez dentistes et équipe'),
      desc: t(
        'سجّل الأطباء بأسعارهم الخاصة، وادّي كل فني حسابه وصلاحياته.',
        'Add doctors with their own prices and give each technician an account and permissions.',
        'Ajoutez les dentistes avec leurs tarifs et donnez à chaque prothésiste son accès.',
      ),
    },
    {
      title: t('استلم أول حالة', 'Receive your first case', 'Recevez votre premier cas'),
      desc: t(
        'اطبع تذكرة الحالة بالـ QR، وابعت للطبيب رابط البوابة على واتساب.',
        'Print the QR case ticket and send the doctor their portal link on WhatsApp.',
        'Imprimez le ticket QR et envoyez au dentiste son lien de portail sur WhatsApp.',
      ),
    },
  ]
  const lastIdx = steps.length - 1

  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 75%', 'end 55%'] })
  const line = useSpring(scrollYProgress, LINE_SPRING)
  const [reached, setReached] = useState(reduceMotion ? steps.length : 0)
  useMotionValueEvent(line, 'change', (p) => {
    if (reduceMotion) return
    setReached(steps.filter((_, idx) => p + REACH_EARLY >= idx / lastIdx).length)
  })
  const allDone = reached >= steps.length
  const lineScale = reduceMotion ? 1 : line

  return (
    <section className="mx-auto max-w-[1240px] px-4 py-12 sm:px-6 sm:py-16">
      <div className="bento-card overflow-hidden p-6 sm:p-10">
        <h2 className="font-display text-center text-2xl font-extrabold sm:text-3xl">
          {t('من التسجيل لأول حالة في 4 خطوات', 'From sign-up to your first case in 4 steps', 'De l’inscription à votre premier cas en 4 étapes')}
        </h2>

        <div ref={ref} className="relative mt-10">
          {/* Track and drawn line: horizontal on wide screens, vertical on phones */}
          <span aria-hidden="true" className="absolute start-[22px] top-0 bottom-0 w-0.5 lg:start-[12.5%] lg:end-[12.5%] lg:top-[22px] lg:bottom-auto lg:h-0.5 lg:w-auto" style={{ background: 'var(--border-hairline)' }} />
          <motion.span
            aria-hidden="true"
            className="absolute start-[22px] top-0 bottom-0 hidden w-0.5 lg:start-[12.5%] lg:end-[12.5%] lg:top-[22px] lg:bottom-auto lg:block lg:h-0.5 lg:w-auto"
            style={{ background: 'var(--brand-teal-solid)', scaleX: lineScale, transformOrigin: isRtl ? 'right' : 'left' }}
          />
          <motion.span
            aria-hidden="true"
            className="absolute start-[22px] top-0 bottom-0 w-0.5 lg:hidden"
            style={{ background: 'var(--brand-teal-solid)', scaleY: lineScale, transformOrigin: 'top' }}
          />

          <ol className="relative grid grid-cols-1 gap-8 lg:grid-cols-4 lg:gap-5">
            {steps.map((s, idx) => {
              const lit = idx < reached
              return (
                <li key={s.title} className="flex gap-4 lg:flex-col lg:items-center lg:text-center">
                  <motion.span
                    className="font-num relative z-10 flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 text-sm font-extrabold transition-colors duration-300"
                    style={{
                      borderColor: lit ? 'var(--brand-teal-solid)' : 'var(--border-strong)',
                      background: lit ? 'var(--brand-teal-solid)' : 'var(--bg-surface-solid)',
                      color: lit ? 'var(--ink-on-fill)' : 'var(--ink-muted)',
                    }}
                    animate={lit && !reduceMotion ? NODE_POP : undefined}
                    transition={NODE_POP_TIMING}
                  >
                    {idx + 1}
                  </motion.span>
                  <div className="pt-1.5 lg:pt-0">
                    <h3 className="text-sm font-extrabold" style={{ color: lit ? 'var(--ink-primary)' : 'var(--ink-secondary)' }}>
                      {s.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-6" style={{ color: 'var(--ink-secondary)' }}>
                      {s.desc}
                    </p>
                  </div>
                </li>
              )
            })}
          </ol>
        </div>

        <div className="mt-10 flex min-h-[64px] justify-center">
          <AnimatePresence>
            {allDone && (
              <motion.div
                key="first-case"
                initial={reduceMotion ? false : TICKET_FROM}
                animate={TICKET_TO}
                transition={TICKET_SPRING}
                className="inline-flex items-center gap-3 rounded-2xl border-2 border-dashed px-5 py-3"
                style={{ borderColor: 'var(--brand-teal-solid)', background: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}
              >
                <CheckCircle size={22} />
                <span className="text-sm font-extrabold">
                  {t('أول حالة اتسجلت في معملك', 'Your first case is in', 'Votre premier cas est enregistré')}
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  )
}
