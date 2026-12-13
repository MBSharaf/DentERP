import { useState } from 'react'
import { CheckCircle, X } from '../icons'
import { pickLang } from '../../api/enums'
import type { Lang } from '../../i18n/translations'
import { Card } from '../ui/Card'
import { Button } from '../ui/Button'

interface FirstStepsCardProps {
  lang: Lang
  tenantId: string
  hasDoctors: boolean
  hasCases: boolean
  onAddDoctor: () => void
  onNewCase: () => void
  onLabProfile: () => void
}

const storageKey = (tenantId: string) => `denttag_first_steps_hidden_${tenantId}`

/** Shown to a lab owner until the lab has a doctor and a case, or until they hide it. */
export function FirstStepsCard({ lang, tenantId, hasDoctors, hasCases, onAddDoctor, onNewCase, onLabProfile }: FirstStepsCardProps) {
  const [hidden, setHidden] = useState(() => localStorage.getItem(storageKey(tenantId)) === '1')
  if (hidden || (hasDoctors && hasCases)) return null

  const steps = [
    {
      done: hasDoctors,
      title: pickLang(lang, 'ضيف أول دكتور', 'Add your first doctor', 'Ajoutez votre premier dentiste'),
      hint: pickLang(lang, 'اسمه وعيادته ورقم موبايله.', 'Name, clinic and mobile number.', 'Nom, cabinet et mobile.'),
      action: onAddDoctor,
    },
    {
      done: hasCases,
      title: pickLang(lang, 'سجّل أول حالة', 'Log your first case', 'Enregistrez votre premier cas'),
      hint: pickLang(lang, 'اختار الدكتور والأسنان ونوع التركيبة، والسعر بيتحسب لوحده.', 'Pick the doctor, teeth and restoration; the price is calculated for you.', 'Choisissez le dentiste, les dents et la prothèse ; le prix est calculé.'),
      action: onNewCase,
    },
    {
      done: false,
      title: pickLang(lang, 'راجع أسعارك وبيانات المعمل', 'Check your prices and lab details', 'Vérifiez vos prix et votre labo'),
      hint: pickLang(lang, 'الأسعار الافتراضية والشعار اللي بيطلع على الفواتير.', 'Default prices and the logo printed on invoices.', 'Prix par défaut et logo des factures.'),
      action: onLabProfile,
    },
  ]

  const hide = () => {
    localStorage.setItem(storageKey(tenantId), '1')
    setHidden(true)
  }

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold">{pickLang(lang, 'ابدأ من هنا', 'Start here', 'Commencez ici')}</h2>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
            {pickLang(lang, 'تلات خطوات وتبقى أول حالة في السيستم.', 'Three steps to your first case in the system.', 'Trois étapes vers votre premier cas.')}
          </p>
        </div>
        <button
          type="button"
          onClick={hide}
          aria-label={pickLang(lang, 'إخفاء', 'Hide', 'Masquer')}
          className="cursor-pointer rounded-lg p-1.5"
          style={{ color: 'var(--ink-muted)' }}
        >
          <X size={16} />
        </button>
      </div>
      <ol className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        {steps.map((s) => (
          <li
            key={s.title}
            className="flex flex-col gap-2 rounded-[var(--radius-control)] border p-3"
            style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}
          >
            <div className="flex items-center gap-2">
              {s.done ? (
                <CheckCircle size={18} style={{ color: 'var(--semantic-success)' }} />
              ) : (
                <span aria-hidden="true" className="inline-block h-[18px] w-[18px] rounded-full border-2" style={{ borderColor: 'var(--ink-subtle)' }} />
              )}
              <span className={`text-sm font-bold ${s.done ? 'line-through opacity-60' : ''}`}>{s.title}</span>
            </div>
            <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
              {s.hint}
            </p>
            {!s.done && (
              <div className="mt-auto">
                <Button size="sm" onClick={s.action}>
                  {pickLang(lang, 'يلا', 'Go', 'Aller')}
                </Button>
              </div>
            )}
          </li>
        ))}
      </ol>
    </Card>
  )
}
