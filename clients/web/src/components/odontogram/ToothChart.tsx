import { pickLang } from '../../api/enums'
import type { Lang } from '../../i18n/translations'
import { cn } from '../../lib/cn'
import { Button } from '../ui/Button'
import { ChartTooth, ConnectorDot } from './ChartParts'
import type { CaseDefaults } from './caseLines'
import { billedTeeth, teethBetween, type ChartState } from './chart'
import { CHART_HEIGHT, CHART_WIDTH, PLACED_TEETH, placedConnectors } from './layout'
import { ROLE_META, ROLE_ORDER } from './roles'
import { ToothJobDialog, type ChartService } from './ToothJobDialog'
import { ToothPaintDefs } from './ToothShape'
import { useToothChart } from './useToothChart'

/** Whole-arch shortcuts stop at the second molar: wisdom teeth are set one by one. */
const REGIONS = [
  { id: 'upper', ar: 'الفك العلوي', en: 'Upper jaw', fr: 'Maxillaire', teeth: teethBetween('17', '27') },
  { id: 'upper-front', ar: 'الأمامية العلوية', en: 'Upper front', fr: 'Antérieur sup.', teeth: teethBetween('13', '23') },
  { id: 'lower', ar: 'الفك السفلي', en: 'Lower jaw', fr: 'Mandibule', teeth: teethBetween('47', '37') },
  { id: 'lower-front', ar: 'الأمامية السفلية', en: 'Lower front', fr: 'Antérieur inf.', teeth: teethBetween('43', '33') },
]

const CORNER_INSET = 4

interface ToothChartProps {
  lang: Lang
  chart: ChartState
  onChange: (next: ChartState) => void
  services: ChartService[]
  /** The case's own type and shade, followed by every tooth without its own. */
  defaults: CaseDefaults
  /** A mockup is one design service, so its teeth have no type of their own. */
  hideService?: boolean
}

/** The case's teeth: tap a tooth to say what it is, then join neighbours with the dots between them. */
export function ToothChart({ lang, chart, onChange, services, defaults, hideService = false }: ToothChartProps) {
  const steps = useToothChart(chart, onChange)
  const count = billedTeeth(chart).length
  const hasTeeth = Object.keys(chart.teeth).length > 0
  const lastRole = ROLE_META[steps.lastJob.role]
  const lastRoleName = pickLang(lang, lastRole.ar, lastRole.en, lastRole.fr)
  const serviceOf = (fdi: string) => (hideService ? '' : (chart.teeth[fdi].serviceId ?? defaults.serviceId))

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-ink-secondary" aria-live="polite">
          {pickLang(lang, 'المطلوب تصنيعه:', 'To make:', 'À réaliser :')} <strong className="font-num text-ink">{count}</strong> {pickLang(lang, 'وحدة', count === 1 ? 'unit' : 'units', 'élément(s)')}
        </p>
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant={steps.isRepeating ? 'primary' : 'secondary'} aria-pressed={steps.isRepeating} onClick={steps.toggleRepeating}>
            {steps.isRepeating ? pickLang(lang, 'إنهاء التكرار', 'Stop repeating', 'Terminer') : pickLang(lang, 'كرر على أسنان تانية', 'Repeat on other teeth', 'Répéter')}
          </Button>
          <Button size="sm" variant="ghost" disabled={!hasTeeth} onClick={steps.clear}>
            {pickLang(lang, 'مسح الكل', 'Clear all', 'Tout effacer')}
          </Button>
        </div>
      </div>

      <div className={cn('rounded-2xl border border-hairline bg-surface p-2', steps.isRepeating && 'border-[var(--brand-teal)]')}>
        <div className="relative mx-auto max-w-[27rem]" dir="ltr">
          <svg viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`} className="block h-auto w-full touch-manipulation select-none" role="group" aria-label={pickLang(lang, 'خريطة الأسنان', 'Tooth chart', 'Schéma dentaire')}>
            <ToothPaintDefs />
            <g className="tooth-side">
              <text x={CORNER_INSET} y="16">{pickLang(lang, 'يمين المريض', 'Patient right', 'Droite du patient')}</text>
              <text x={CHART_WIDTH - CORNER_INSET} y="16" textAnchor="end">{pickLang(lang, 'شمال المريض', 'Patient left', 'Gauche du patient')}</text>
            </g>
            {PLACED_TEETH.map((tooth) => (
              <ChartTooth key={tooth.fdi} lang={lang} tooth={tooth} job={chart.teeth[tooth.fdi]} onPick={steps.pick} />
            ))}
            {placedConnectors(chart.teeth).map((connector) => (
              <ConnectorDot
                key={connector.key}
                lang={lang}
                connector={connector}
                isJoined={chart.connectors.includes(connector.key)}
                isMismatch={serviceOf(connector.a) !== serviceOf(connector.b)}
                onToggle={steps.toggleLink}
              />
            ))}
          </svg>
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <div className="w-[46%]" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
              {hasTeeth ? (
                <ChartLegend lang={lang} chart={chart} />
              ) : (
                <p className="text-center text-xs leading-relaxed text-ink-muted">{pickLang(lang, 'اضغط على السن واختار نوعه', 'Tap a tooth and choose its type', 'Touchez une dent et choisissez son type')}</p>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-secondary">
        <span>{pickLang(lang, `«${lastRoleName}» على الباقي في:`, `Fill the rest with “${lastRoleName}”:`, `Compléter avec « ${lastRoleName} » :`)}</span>
        {REGIONS.map((region) => (
          <Button key={region.id} size="sm" onClick={() => steps.fill(region.teeth)}>
            {pickLang(lang, region.ar, region.en, region.fr)}
          </Button>
        ))}
      </div>
      <p className="hidden text-xs text-ink-muted sm:block">
        {pickLang(lang, 'Ctrl + ضغطة: نفس إعدادات آخر سن. Shift + ضغطة: كل الأسنان لحد هنا.', 'Ctrl + click: same settings as the last tooth. Shift + click: every tooth up to here.', 'Ctrl + clic : mêmes réglages que la dernière dent. Maj + clic : toutes les dents jusqu’ici.')}
      </p>

      {steps.openTooth ? (
        <ToothJobDialog
          key={steps.openTooth}
          lang={lang}
          fdi={steps.openTooth}
          current={chart.teeth[steps.openTooth]}
          suggested={steps.lastJob}
          services={hideService ? [] : services}
          defaults={defaults}
          onClose={steps.closeTooth}
          onSave={steps.save}
          onRemove={steps.remove}
        />
      ) : null}
    </div>
  )
}

/** Names only the types this case uses, in the middle of the arches. */
function ChartLegend({ lang, chart }: { lang: Lang; chart: ChartState }) {
  const used = new Set(Object.values(chart.teeth).map((job) => job.role))
  return (
    <ul className="space-y-1">
      {ROLE_ORDER.filter((role) => used.has(role)).map((role) => (
        <li key={role} className="flex items-center gap-2 text-xs font-semibold text-ink">
          <span aria-hidden="true" className="size-3 shrink-0 rounded-[3px]" style={{ backgroundColor: ROLE_META[role].color }} />
          {pickLang(lang, ROLE_META[role].ar, ROLE_META[role].en, ROLE_META[role].fr)}
        </li>
      ))}
    </ul>
  )
}
