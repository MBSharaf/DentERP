import type { KeyboardEvent, MouseEvent } from 'react'
import { pickLang } from '../../api/enums'
import type { Lang } from '../../i18n/translations'
import type { ToothJob } from './chart'
import { toothName, type PlacedConnector, type PlacedTooth } from './layout'
import { ROLE_META } from './roles'
import { ToothShape } from './ToothShape'
import type { PickModifiers } from './useToothChart'

const UNSET_COLOR = '#A9AEB5'
const NARROW_TOOTH = 36
const LABEL_SIZE = 13
const SMALL_LABEL_SIZE = 11
/** Where the implant screw sits below the number. */
const IMPLANT_OFFSET = 11

const isActivationKey = (event: KeyboardEvent) => event.key === 'Enter' || event.key === ' '
const modifiersOf = (event: MouseEvent | KeyboardEvent): PickModifiers => ({ repeat: event.ctrlKey || event.metaKey, range: event.shiftKey })

interface ChartToothProps {
  lang: Lang
  tooth: PlacedTooth
  job: ToothJob | undefined
  onPick: (fdi: string, modifiers: PickModifiers) => void
}

/** A tooth on the chart: its colour says what it is, its number who it is. */
export function ChartTooth({ lang, tooth, job, onPick }: ChartToothProps) {
  const { fdi } = tooth
  const role = job && ROLE_META[job.role]
  const state = [role && pickLang(lang, role.ar, role.en, role.fr), job?.implant && pickLang(lang, 'على زرعة', 'on implant', 'sur implant')].filter(Boolean)
  const label = [`${pickLang(lang, 'سن', 'Tooth', 'Dent')} ${fdi} - ${toothName(fdi, lang)}`, ...state].join(pickLang(lang, '، ', ', '))

  return (
    <g
      transform={`translate(${tooth.x} ${tooth.y})`}
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-pressed={Boolean(job)}
      className="tooth-node"
      onClick={(event) => onPick(fdi, modifiersOf(event))}
      onKeyDown={(event) => {
        if (!isActivationKey(event)) return
        event.preventDefault()
        onPick(fdi, modifiersOf(event))
      }}
    >
      <title>{label}</title>
      <g className="tooth-inner">
        <ToothShape tooth={tooth} color={role?.color ?? UNSET_COLOR} ghost={job?.role === 'missing'} />
        <text className="tooth-label" textAnchor="middle" dominantBaseline="central" fontSize={tooth.width < NARROW_TOOTH ? SMALL_LABEL_SIZE : LABEL_SIZE}>
          {fdi}
        </text>
        {job?.implant ? (
          <g transform={`translate(0 ${IMPLANT_OFFSET})`} aria-hidden="true">
            <circle r="3.6" fill="#fff" stroke="#14181d" strokeWidth="1" />
            <circle r="1.3" fill="#14181d" />
          </g>
        ) : null}
      </g>
    </g>
  )
}

interface ConnectorDotProps {
  lang: Lang
  connector: PlacedConnector
  isJoined: boolean
  /** The two teeth are priced as different restoration types, which a real bridge cannot be. */
  isMismatch: boolean
  onToggle: (key: string) => void
}

const LINK_COLORS = { joined: '#12B312', mismatch: '#E11D2E', open: '#9AA3AD' } as const

function linkState(isJoined: boolean, isMismatch: boolean): keyof typeof LINK_COLORS {
  if (!isJoined) return 'open'
  return isMismatch ? 'mismatch' : 'joined'
}

/** The dot between two neighbours: green joined, grey apart, red joined but made of different types. */
export function ConnectorDot({ lang, connector, isJoined, isMismatch, onToggle }: ConnectorDotProps) {
  const state = linkState(isJoined, isMismatch)
  const names = {
    joined: pickLang(lang, 'متصل', 'joined', 'reliées'),
    mismatch: pickLang(lang, 'متصل، لكن نوعي التركيبة مختلفين', 'joined, but the two types differ', 'reliées, mais de types différents'),
    open: pickLang(lang, 'منفصل', 'apart', 'séparées'),
  }
  const label = `${pickLang(lang, 'وصلة', 'Link', 'Liaison')} ${connector.a}-${connector.b}: ${names[state]}`
  const toggle = () => onToggle(connector.key)

  return (
    <g
      transform={`translate(${connector.x} ${connector.y})`}
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-pressed={isJoined}
      className="tooth-link"
      onClick={toggle}
      onKeyDown={(event) => {
        if (!isActivationKey(event)) return
        event.preventDefault()
        toggle()
      }}
    >
      <title>{label}</title>
      <circle r="12" fill="transparent" />
      <circle r="5.5" className="tooth-link-dot" fill={LINK_COLORS[state]} />
      <circle cx="-1.6" cy="-1.8" r="1.6" fill="#fff" fillOpacity="0.65" />
    </g>
  )
}
