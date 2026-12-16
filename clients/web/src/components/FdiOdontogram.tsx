import { useMemo, useState, type KeyboardEvent } from 'react'
import { pickLang } from '../api/enums'
import type { Lang } from '../i18n/translations'

export type ToothRole =
  | 'anatomic_crown'
  | 'reduced_crown'
  | 'pontic'
  | 'cantilever'
  | 'adjacent'
  | 'antagonist'

export type ConnectionMode = 'separate' | 'connected' | 'bridge'
export type BridgeSubType = 'pontic' | 'cantilever'
export type ArchSide = 'both' | 'right' | 'left'

export interface OdontogramState {
  connectionMode: ConnectionMode
  bridgeSubType: BridgeSubType
  toothRoles: Record<string, ToothRole>
}

export const EMPTY_ODONTOGRAM_STATE: OdontogramState = {
  connectionMode: 'separate',
  bridgeSubType: 'pontic',
  toothRoles: {},
}

export const RESTORATIVE_ROLES = new Set<ToothRole>([
  'anatomic_crown',
  'reduced_crown',
  'pontic',
  'cantilever',
])

export function getBilledTeethFromState(state: OdontogramState): string[] {
  return Object.entries(state.toothRoles)
    .filter(([, role]) => RESTORATIVE_ROLES.has(role))
    .map(([fdi]) => fdi)
    .sort((a, b) => Number(a) - Number(b))
}

export function serializeOdontogramState(state: OdontogramState): string | null {
  const entries = Object.entries(state.toothRoles)
  if (entries.length === 0) return null
  const suspendedTeeth = entries
    .filter(([, r]) => r === 'pontic' || r === 'cantilever')
    .map(([fdi]) => fdi)
    .sort((a, b) => Number(a) - Number(b))
  const abutmentTeeth = entries
    .filter(([, r]) => r === 'anatomic_crown' || r === 'reduced_crown')
    .map(([fdi]) => fdi)
    .sort((a, b) => Number(a) - Number(b))
  return JSON.stringify({
    connectionMode: state.connectionMode,
    bridgeSubType: state.connectionMode === 'bridge' ? state.bridgeSubType : null,
    toothRoles: state.toothRoles,
    abutmentTeeth,
    suspendedTeeth,
  })
}

export function parseOdontogramState(json: string | null | undefined, fallbackTeethCsv?: string): OdontogramState {
  if (json) {
    try {
      const parsed = JSON.parse(json) as Partial<OdontogramState>
      if (parsed && typeof parsed === 'object' && parsed.toothRoles && typeof parsed.toothRoles === 'object') {
        return {
          connectionMode:
            parsed.connectionMode === 'connected' || parsed.connectionMode === 'bridge'
              ? parsed.connectionMode
              : 'separate',
          bridgeSubType: parsed.bridgeSubType === 'cantilever' ? 'cantilever' : 'pontic',
          toothRoles: parsed.toothRoles,
        }
      }
    } catch {
      // fall through
    }
  }
  const roles: Record<string, ToothRole> = {}
  if (fallbackTeethCsv) {
    for (const token of fallbackTeethCsv.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean)) {
      roles[token] = 'anatomic_crown'
    }
  }
  return { connectionMode: 'separate', bridgeSubType: 'pontic', toothRoles: roles }
}

export interface RoleMeta {
  key: ToothRole
  color: string
  stroke: string
  textColor: string
  ar: string
  en: string
  fr: string
  reasonAr: string
  reasonEn: string
  reasonFr: string
  billed: boolean
}

export const TOOTH_ROLE_META: Record<ToothRole, RoleMeta> = {
  anatomic_crown: {
    key: 'anatomic_crown',
    color: '#8E24AA',
    stroke: '#6A1B9A',
    textColor: '#FFFFFF',
    ar: 'تاج كامل (دعامة)',
    en: 'Anatomic Crown',
    fr: 'Couronne anatomique',
    reasonAr: 'اللون البنفسجي: تاج تشريحي كامل يغطي السن المحضّر بالكامل (ويُستخدم كدعامة في المتصل أو الجسر).',
    reasonEn: 'Purple: Full-contour anatomic crown covering the prepared tooth (or bridge abutment).',
    reasonFr: 'Violet : Couronne anatomique complète (ou pilier de bridge).',
    billed: true,
  },
  reduced_crown: {
    key: 'reduced_crown',
    color: '#1F7A6F',
    stroke: '#14534B',
    textColor: '#FFFFFF',
    ar: 'تاج مُقلل (Coping)',
    en: 'Reduced Crown',
    fr: 'Chape réduite',
    reasonAr: 'اللون الأخضر الفيروزي: تاج مُقلل/هيكل داخلي يحتاج إضافة طبقات بورسلين (Cutback / Coping).',
    reasonEn: 'Teal green: Reduced framework/coping prepared for porcelain layering.',
    reasonFr: 'Vert sarcelle : Armature réduite destinée à la stratification.',
    billed: true,
  },
  pontic: {
    key: 'pontic',
    color: '#B91C1C',
    stroke: '#7F1D1D',
    textColor: '#FFFFFF',
    ar: 'بونتيك (سن معلّق)',
    en: 'Pontic (Suspended)',
    fr: 'Intermédiaire (Pontic)',
    reasonAr: 'اللون الأحمر القرمزي: سن معلّق (تحته فاضي بدون جذر أو دعامة) مربوط بين دعامتين داخل الجسر.',
    reasonEn: 'Crimson red: Suspended pontic tooth over an edentulous gap, linked to abutments in a bridge.',
    reasonFr: 'Rouge cramoisi : Dent intermédiaire suspendue entre deux piliers.',
    billed: true,
  },
  cantilever: {
    key: 'cantilever',
    color: '#D84315',
    stroke: '#9A2E0E',
    textColor: '#FFFFFF',
    ar: 'كانتليفر (معلّق طرفي)',
    en: 'Cantilever (Free-End)',
    fr: 'Cantilever (Extension)',
    reasonAr: 'اللون البرتقالي المرجاني: سن معلّق من جهة واحدة فقط (سنتين/دعامات جنبه وتحته فاضي — كانتليفر).',
    reasonEn: 'Coral red: Cantilever pontic suspended from one side only, supported by adjacent abutment(s).',
    reasonFr: 'Corail : Extension cantilever suspendue d’un seul côté.',
    billed: true,
  },
  adjacent: {
    key: 'adjacent',
    color: '#D99B00',
    stroke: '#9A6D00',
    textColor: '#1E1B18',
    ar: 'سن مجاور (مرجعي)',
    en: 'Adjacent Tooth',
    fr: 'Dent adjacente',
    reasonAr: 'اللون الأصفر الذهبي: سن طبيعي مجاور للتركيبة لضبط نقاط التماس فقط (لا يُحسب في التكلفة).',
    reasonEn: 'Amber gold: Natural adjacent reference tooth for contact points only (not billed).',
    reasonFr: 'Doré : Dent naturelle adjacente de référence (non facturée).',
    billed: false,
  },
  antagonist: {
    key: 'antagonist',
    color: '#EA580C',
    stroke: '#9A3412',
    textColor: '#FFFFFF',
    ar: 'سن مقابل (عضة)',
    en: 'Antagonist',
    fr: 'Antagoniste',
    reasonAr: 'اللون البرتقالي: سن مقابل في الفك الآخر لضبط الإطباق والعضة فقط (لا يُحسب في التكلفة).',
    reasonEn: 'Orange: Opposing antagonist tooth for occlusion/bite reference only (not billed).',
    reasonFr: 'Orange : Dent antagoniste pour le réglage de l’occlusion (non facturée).',
    billed: false,
  },
}

export const ROLE_ORDER: ToothRole[] = [
  'anatomic_crown',
  'reduced_crown',
  'pontic',
  'cantilever',
  'adjacent',
  'antagonist',
]

interface ToothDef {
  fdi: string
  x: number
  y: number
  rx: number
  ry: number
  rot: number
  kind: 'ant' | 'can' | 'pre' | 'mol'
  arch: 'upper' | 'lower'
  side: 'right' | 'left'
  region: 'anterior' | 'posterior'
  nameAr: string
  nameEn: string
}

// Anatomical 32-tooth FDI arch (Exocad occlusal arrangement)
const FDI_ARCH_LAYOUT: ToothDef[] = [
  // Upper Right (11..18)
  { fdi: '11', x: 172, y: 46, rx: 14, ry: 17, rot: -6, kind: 'ant', arch: 'upper', side: 'right', region: 'anterior', nameAr: 'قاطع مركزي علوي أيمن', nameEn: 'Upper Right Central Incisor' },
  { fdi: '12', x: 141, y: 54, rx: 12.5, ry: 15.5, rot: -18, kind: 'ant', arch: 'upper', side: 'right', region: 'anterior', nameAr: 'قاطع جانبي علوي أيمن', nameEn: 'Upper Right Lateral Incisor' },
  { fdi: '13', x: 114, y: 73, rx: 13.5, ry: 16.5, rot: -32, kind: 'can', arch: 'upper', side: 'right', region: 'anterior', nameAr: 'ناب علوي أيمن', nameEn: 'Upper Right Canine' },
  { fdi: '14', x: 95, y: 102, rx: 15, ry: 15.5, rot: -18, kind: 'pre', arch: 'upper', side: 'right', region: 'posterior', nameAr: 'ضاحك أول علوي أيمن', nameEn: 'Upper Right First Premolar' },
  { fdi: '15', x: 83, y: 135, rx: 15.5, ry: 16, rot: -10, kind: 'pre', arch: 'upper', side: 'right', region: 'posterior', nameAr: 'ضاحك ثانٍ علوي أيمن', nameEn: 'Upper Right Second Premolar' },
  { fdi: '16', x: 75, y: 173, rx: 19, ry: 18.5, rot: -4, kind: 'mol', arch: 'upper', side: 'right', region: 'posterior', nameAr: 'ضرس أول علوي أيمن', nameEn: 'Upper Right First Molar' },
  { fdi: '17', x: 73, y: 213, rx: 18.5, ry: 17.5, rot: 0, kind: 'mol', arch: 'upper', side: 'right', region: 'posterior', nameAr: 'ضرس ثانٍ علوي أيمن', nameEn: 'Upper Right Second Molar' },
  { fdi: '18', x: 76, y: 251, rx: 17, ry: 16.5, rot: 4, kind: 'mol', arch: 'upper', side: 'right', region: 'posterior', nameAr: 'ضرس العقل العلوي الأيمن', nameEn: 'Upper Right Third Molar' },
  // Upper Left (21..28)
  { fdi: '21', x: 208, y: 46, rx: 14, ry: 17, rot: 6, kind: 'ant', arch: 'upper', side: 'left', region: 'anterior', nameAr: 'قاطع مركزي علوي أيسر', nameEn: 'Upper Left Central Incisor' },
  { fdi: '22', x: 239, y: 54, rx: 12.5, ry: 15.5, rot: 18, kind: 'ant', arch: 'upper', side: 'left', region: 'anterior', nameAr: 'قاطع جانبي علوي أيسر', nameEn: 'Upper Left Lateral Incisor' },
  { fdi: '23', x: 266, y: 73, rx: 13.5, ry: 16.5, rot: 32, kind: 'can', arch: 'upper', side: 'left', region: 'anterior', nameAr: 'ناب علوي أيسر', nameEn: 'Upper Left Canine' },
  { fdi: '24', x: 285, y: 102, rx: 15, ry: 15.5, rot: 18, kind: 'pre', arch: 'upper', side: 'left', region: 'posterior', nameAr: 'ضاحك أول علوي أيسر', nameEn: 'Upper Left First Premolar' },
  { fdi: '25', x: 297, y: 135, rx: 15.5, ry: 16, rot: 10, kind: 'pre', arch: 'upper', side: 'left', region: 'posterior', nameAr: 'ضاحك ثانٍ علوي أيسر', nameEn: 'Upper Left Second Premolar' },
  { fdi: '26', x: 305, y: 173, rx: 19, ry: 18.5, rot: 4, kind: 'mol', arch: 'upper', side: 'left', region: 'posterior', nameAr: 'ضرس أول علوي أيسر', nameEn: 'Upper Left First Molar' },
  { fdi: '27', x: 307, y: 213, rx: 18.5, ry: 17.5, rot: 0, kind: 'mol', arch: 'upper', side: 'left', region: 'posterior', nameAr: 'ضرس ثانٍ علوي أيسر', nameEn: 'Upper Left Second Molar' },
  { fdi: '28', x: 304, y: 251, rx: 17, ry: 16.5, rot: -4, kind: 'mol', arch: 'upper', side: 'left', region: 'posterior', nameAr: 'ضرس العقل العلوي الأيسر', nameEn: 'Upper Left Third Molar' },
  // Lower Right (48..41)
  { fdi: '48', x: 79, y: 298, rx: 17, ry: 16.5, rot: -5, kind: 'mol', arch: 'lower', side: 'right', region: 'posterior', nameAr: 'ضرس العقل السفلي الأيمن', nameEn: 'Lower Right Third Molar' },
  { fdi: '47', x: 77, y: 336, rx: 18.5, ry: 17.5, rot: 0, kind: 'mol', arch: 'lower', side: 'right', region: 'posterior', nameAr: 'ضرس ثانٍ سفلي أيمن', nameEn: 'Lower Right Second Molar' },
  { fdi: '46', x: 82, y: 376, rx: 19, ry: 18.5, rot: 6, kind: 'mol', arch: 'lower', side: 'right', region: 'posterior', nameAr: 'ضرس أول سفلي أيمن', nameEn: 'Lower Right First Molar' },
  { fdi: '45', x: 93, y: 413, rx: 15, ry: 15, rot: 14, kind: 'pre', arch: 'lower', side: 'right', region: 'posterior', nameAr: 'ضاحك ثانٍ سفلي أيمن', nameEn: 'Lower Right Second Premolar' },
  { fdi: '44', x: 110, y: 443, rx: 14.5, ry: 14.5, rot: 24, kind: 'pre', arch: 'lower', side: 'right', region: 'posterior', nameAr: 'ضاحك أول سفلي أيمن', nameEn: 'Lower Right First Premolar' },
  { fdi: '43', x: 131, y: 467, rx: 12.5, ry: 15, rot: 32, kind: 'can', arch: 'lower', side: 'right', region: 'anterior', nameAr: 'ناب سفلي أيمن', nameEn: 'Lower Right Canine' },
  { fdi: '42', x: 154, y: 481, rx: 11, ry: 14, rot: 16, kind: 'ant', arch: 'lower', side: 'right', region: 'anterior', nameAr: 'قاطع جانبي سفلي أيمن', nameEn: 'Lower Right Lateral Incisor' },
  { fdi: '41', x: 178, y: 487, rx: 10.5, ry: 13.5, rot: 5, kind: 'ant', arch: 'lower', side: 'right', region: 'anterior', nameAr: 'قاطع مركزي سفلي أيمن', nameEn: 'Lower Right Central Incisor' },
  // Lower Left (31..38)
  { fdi: '31', x: 202, y: 487, rx: 10.5, ry: 13.5, rot: -5, kind: 'ant', arch: 'lower', side: 'left', region: 'anterior', nameAr: 'قاطع مركزي سفلي أيسر', nameEn: 'Lower Left Central Incisor' },
  { fdi: '32', x: 226, y: 481, rx: 11, ry: 14, rot: -16, kind: 'ant', arch: 'lower', side: 'left', region: 'anterior', nameAr: 'قاطع جانبي سفلي أيسر', nameEn: 'Lower Left Lateral Incisor' },
  { fdi: '33', x: 249, y: 467, rx: 12.5, ry: 15, rot: -32, kind: 'can', arch: 'lower', side: 'left', region: 'anterior', nameAr: 'ناب سفلي أيسر', nameEn: 'Lower Left Canine' },
  { fdi: '34', x: 270, y: 443, rx: 14.5, ry: 14.5, rot: -24, kind: 'pre', arch: 'lower', side: 'left', region: 'posterior', nameAr: 'ضاحك أول سفلي أيسر', nameEn: 'Lower Left First Premolar' },
  { fdi: '35', x: 287, y: 413, rx: 15, ry: 15, rot: -14, kind: 'pre', arch: 'lower', side: 'left', region: 'posterior', nameAr: 'ضاحك ثانٍ سفلي أيسر', nameEn: 'Lower Left Second Premolar' },
  { fdi: '36', x: 298, y: 376, rx: 19, ry: 18.5, rot: -6, kind: 'mol', arch: 'lower', side: 'left', region: 'posterior', nameAr: 'ضرس أول سفلي أيسر', nameEn: 'Lower Left First Molar' },
  { fdi: '37', x: 303, y: 336, rx: 18.5, ry: 17.5, rot: 0, kind: 'mol', arch: 'lower', side: 'left', region: 'posterior', nameAr: 'ضرس ثانٍ سفلي أيسر', nameEn: 'Lower Left Second Molar' },
  { fdi: '38', x: 301, y: 298, rx: 17, ry: 16.5, rot: 5, kind: 'mol', arch: 'lower', side: 'left', region: 'posterior', nameAr: 'ضرس العقل السفلي الأيسر', nameEn: 'Lower Left Third Molar' },
]

const UPPER_SEQUENCE = ['18', '17', '16', '15', '14', '13', '12', '11', '21', '22', '23', '24', '25', '26', '27', '28']
const LOWER_SEQUENCE = ['48', '47', '46', '45', '44', '43', '42', '41', '31', '32', '33', '34', '35', '36', '37', '38']
const TOOTH_MAP = new Map<string, ToothDef>(FDI_ARCH_LAYOUT.map((t) => [t.fdi, t]))

/** Auto-assigns Bridge roles along contiguous spans when switching to Bridge mode or picking an arch preset in Bridge mode. */
function applyBridgeDefaults(
  roles: Record<string, ToothRole>,
  bridgeSubType: BridgeSubType,
): Record<string, ToothRole> {
  const next: Record<string, ToothRole> = { ...roles }
  for (const seq of [UPPER_SEQUENCE, LOWER_SEQUENCE]) {
    let i = 0
    while (i < seq.length) {
      if (!RESTORATIVE_ROLES.has(next[seq[i]])) {
        i++
        continue
      }
      const span: string[] = []
      while (i < seq.length && RESTORATIVE_ROLES.has(next[seq[i]])) {
        span.push(seq[i])
        i++
      }
      if (span.length >= 3 && bridgeSubType === 'pontic') {
        span.forEach((fdi, idx) => {
          next[fdi] = idx === 0 || idx === span.length - 1 ? 'anatomic_crown' : 'pontic'
        })
      } else if (span.length >= 2 && bridgeSubType === 'cantilever') {
        span.forEach((fdi, idx) => {
          next[fdi] = idx === span.length - 1 ? 'cantilever' : 'anatomic_crown'
        })
      }
    }
  }
  return next
}

interface FdiOdontogramProps {
  lang: Lang
  selected: string[]
  onToggle?: (fdi: string) => void
  onSelectPreset?: (teeth: string[]) => void
  value?: OdontogramState
  onChange?: (next: OdontogramState, billedTeeth: string[]) => void
  labels?: {
    hint?: string
    quickClear?: string
  }
}

export function FdiOdontogram({
  lang,
  selected,
  onToggle,
  onSelectPreset,
  value,
  onChange,
  labels,
}: FdiOdontogramProps) {
  const [internalState, setInternalState] = useState<OdontogramState>(() => {
    if (value) return value
    const roles: Record<string, ToothRole> = {}
    for (const t of selected) roles[t] = 'anatomic_crown'
    return { connectionMode: 'separate', bridgeSubType: 'pontic', toothRoles: roles }
  })

  const state: OdontogramState = value ?? internalState
  const [activeBrush, setActiveBrush] = useState<ToothRole>('anatomic_crown')
  const [selectedSide, setSelectedSide] = useState<ArchSide>('both')
  const [hoveredTooth, setHoveredTooth] = useState<ToothDef | null>(null)
  const [lastInteractedFdi, setLastInteractedFdi] = useState<string | null>(null)

  const emit = (next: OdontogramState) => {
    if (!value) setInternalState(next)
    const billed = getBilledTeethFromState(next)
    if (onChange) {
      onChange(next, billed)
    } else if (onSelectPreset) {
      onSelectPreset(billed)
    }
  }

  const billedTeeth = useMemo(() => getBilledTeethFromState(state), [state])
  const suspendedTeeth = useMemo(
    () =>
      Object.entries(state.toothRoles)
        .filter(([, r]) => r === 'pontic' || r === 'cantilever')
        .map(([fdi]) => fdi)
        .sort((a, b) => Number(a) - Number(b)),
    [state.toothRoles],
  )
  const abutmentTeeth = useMemo(
    () =>
      Object.entries(state.toothRoles)
        .filter(([, r]) => r === 'anatomic_crown' || r === 'reduced_crown')
        .map(([fdi]) => fdi)
        .sort((a, b) => Number(a) - Number(b)),
    [state.toothRoles],
  )

  const handleModeChange = (mode: ConnectionMode) => {
    if (mode === 'separate') {
      const cleaned: Record<string, ToothRole> = {}
      for (const [fdi, r] of Object.entries(state.toothRoles)) {
        cleaned[fdi] = r === 'pontic' || r === 'cantilever' ? 'anatomic_crown' : r
      }
      if (activeBrush === 'pontic' || activeBrush === 'cantilever') setActiveBrush('anatomic_crown')
      emit({ ...state, connectionMode: mode, toothRoles: cleaned })
      return
    }
    if (mode === 'connected') {
      const cleaned: Record<string, ToothRole> = {}
      for (const [fdi, r] of Object.entries(state.toothRoles)) {
        cleaned[fdi] = r === 'pontic' || r === 'cantilever' ? 'anatomic_crown' : r
      }
      if (activeBrush === 'pontic' || activeBrush === 'cantilever') setActiveBrush('anatomic_crown')
      emit({ ...state, connectionMode: mode, toothRoles: cleaned })
      return
    }
    // Bridge mode: smartly convert contiguous spans to abutments + pontic/cantilever
    const bridgedRoles = applyBridgeDefaults(state.toothRoles, state.bridgeSubType)
    emit({ ...state, connectionMode: 'bridge', toothRoles: bridgedRoles })
  }

  const handleBridgeSubType = (sub: BridgeSubType) => {
    const updatedRoles = applyBridgeDefaults(state.toothRoles, sub)
    setActiveBrush(sub === 'cantilever' ? 'cantilever' : 'pontic')
    emit({ ...state, connectionMode: 'bridge', bridgeSubType: sub, toothRoles: updatedRoles })
  }

  const handleToothClick = (fdi: string) => {
    setLastInteractedFdi(fdi)
    const currentRole = state.toothRoles[fdi]
    const nextRoles = { ...state.toothRoles }

    if (state.connectionMode === 'bridge') {
      if (!currentRole) {
        nextRoles[fdi] = activeBrush
      } else if (currentRole === activeBrush) {
        delete nextRoles[fdi]
      } else {
        // Clicking an existing tooth with a different brush switches its role (e.g. Abutment <-> Pontic / Cantilever)
        nextRoles[fdi] = activeBrush
      }
    } else if (currentRole === activeBrush) {
      delete nextRoles[fdi]
    } else {
      nextRoles[fdi] = activeBrush
    }

    if (!onChange && onToggle && activeBrush === 'anatomic_crown') {
      onToggle(fdi)
      if (!value) setInternalState({ ...state, toothRoles: nextRoles })
      return
    }
    emit({ ...state, toothRoles: nextRoles })
  }

  const handleRegionSelect = (arch: 'upper' | 'lower', region: 'all' | 'anterior' | 'posterior') => {
    const matching = FDI_ARCH_LAYOUT.filter((t) => {
      if (t.arch !== arch) return false
      if (region !== 'all' && t.region !== region) return false
      if (selectedSide !== 'both' && t.side !== selectedSide) return false
      return true
    }).map((t) => t.fdi)

    const nextRoles: Record<string, ToothRole> = {}
    // Keep reference teeth (adjacent/antagonist) if selecting restorative teeth, or replace cleanly
    const roleForSelection: ToothRole =
      activeBrush === 'adjacent' || activeBrush === 'antagonist'
        ? activeBrush
        : activeBrush === 'reduced_crown'
          ? 'reduced_crown'
          : 'anatomic_crown'

    if (roleForSelection === 'adjacent' || roleForSelection === 'antagonist') {
      Object.assign(nextRoles, state.toothRoles)
      for (const fdi of matching) nextRoles[fdi] = roleForSelection
    } else {
      // Preserve non-billed reference teeth from the other arch if any
      for (const [fdi, r] of Object.entries(state.toothRoles)) {
        if (!RESTORATIVE_ROLES.has(r)) nextRoles[fdi] = r
      }
      for (const fdi of matching) nextRoles[fdi] = roleForSelection
    }

    const finalRoles =
      state.connectionMode === 'bridge' && RESTORATIVE_ROLES.has(roleForSelection)
        ? applyBridgeDefaults(nextRoles, state.bridgeSubType)
        : nextRoles

    setLastInteractedFdi(matching[0] ?? null)
    emit({ ...state, toothRoles: finalRoles })
  }

  const handleClear = () => {
    setLastInteractedFdi(null)
    emit({ ...state, toothRoles: {} })
  }

  const handleKeyDown = (e: KeyboardEvent<SVGGElement>, fdi: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      handleToothClick(fdi)
    }
  }

  // Compute Exocad-style green connector dots between adjacent restorative teeth when Connected or Bridge
  const connectorDots = useMemo(() => {
    if (state.connectionMode === 'separate') return []
    const dots: { key: string; x1: number; y1: number; x2: number; y2: number; mx: number; my: number }[] = []
    for (const seq of [UPPER_SEQUENCE, LOWER_SEQUENCE]) {
      for (let i = 0; i < seq.length - 1; i++) {
        const a = seq[i]
        const b = seq[i + 1]
        if (RESTORATIVE_ROLES.has(state.toothRoles[a]) && RESTORATIVE_ROLES.has(state.toothRoles[b])) {
          const tA = TOOTH_MAP.get(a)!
          const tB = TOOTH_MAP.get(b)!
          dots.push({
            key: `${a}-${b}`,
            x1: tA.x,
            y1: tA.y,
            x2: tB.x,
            y2: tB.y,
            mx: (tA.x + tB.x) / 2,
            my: (tA.y + tB.y) / 2,
          })
        }
      }
    }
    return dots
  }, [state.connectionMode, state.toothRoles])

  // Active inspection notice (hovered tooth, or last interacted tooth, or currently active brush explanation)
  const inspectedTooth = hoveredTooth ?? (lastInteractedFdi ? TOOTH_MAP.get(lastInteractedFdi) ?? null : null)
  const inspectedRole = inspectedTooth ? state.toothRoles[inspectedTooth.fdi] : undefined
  const activeNoticeMeta = inspectedRole ? TOOTH_ROLE_META[inspectedRole] : TOOTH_ROLE_META[activeBrush]

  const modeButtons: { key: ConnectionMode; ar: string; en: string; fr: string; descAr: string }[] = [
    { key: 'separate', ar: 'منفصل', en: 'Separate', fr: 'Séparé', descAr: 'كل سن لوحده بدون ربط' },
    { key: 'connected', ar: 'متصل', en: 'Connected', fr: 'Solidarisé', descAr: 'أسنان مربوطة معاً (Splinted)' },
    { key: 'bridge', ar: 'جسر', en: 'Bridge', fr: 'Bridge', descAr: 'بونتيك أو كانتليفر معلّق' },
  ]

  const regionPresets: { arch: 'upper' | 'lower'; region: 'all' | 'anterior' | 'posterior'; ar: string; en: string; fr: string }[] = [
    { arch: 'upper', region: 'all', ar: 'الفك العلوي', en: 'Upper Arch', fr: 'Arcade Sup.' },
    { arch: 'lower', region: 'all', ar: 'الفك السفلي', en: 'Lower Arch', fr: 'Arcade Inf.' },
    { arch: 'upper', region: 'anterior', ar: 'أمامي علوي', en: 'Upper Anterior', fr: 'Ant. Sup.' },
    { arch: 'lower', region: 'anterior', ar: 'أمامي سفلي', en: 'Lower Anterior', fr: 'Ant. Inf.' },
    { arch: 'upper', region: 'posterior', ar: 'خلفي علوي', en: 'Upper Posterior', fr: 'Post. Sup.' },
    { arch: 'lower', region: 'posterior', ar: 'خلفي سفلي', en: 'Lower Posterior', fr: 'Post. Inf.' },
  ]

  return (
    <div
      className="space-y-3 rounded-2xl border p-3.5 transition-colors"
      style={{
        backgroundColor: 'var(--bg-surface-2)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      {/* Header + Selected Teeth Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold" style={{ color: 'var(--ink-secondary)' }}>
          {labels?.hint ?? pickLang(lang, 'اضغط على الأسنان المطلوبة · المحدد:', 'Click required teeth · Selected:', 'Sélectionnez les dents :')}
        </span>
        <bdi
          dir="ltr"
          className="font-num rounded-full px-2.5 py-0.5 text-xs font-bold"
          style={{
            backgroundColor: billedTeeth.length ? 'var(--bg-teal-tint-strong)' : 'var(--bg-surface-subtle)',
            color: billedTeeth.length ? 'var(--brand-teal-ink)' : 'var(--ink-subtle)',
          }}
        >
          {billedTeeth.length ? `${billedTeeth.join(', ')} (${billedTeeth.length})` : '—'}
        </bdi>
      </div>

      {/* 3 Connection Mode Buttons: منفصل · متصل · جسر */}
      <div className="space-y-2 rounded-xl border p-2.5" style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}>
        <div className="grid grid-cols-3 gap-1.5">
          {modeButtons.map((m) => {
            const active = state.connectionMode === m.key
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => handleModeChange(m.key)}
                className="cursor-pointer rounded-xl border px-2 py-2 text-center text-xs font-bold transition-colors"
                style={{
                  backgroundColor: active ? 'var(--brand-teal-solid)' : 'var(--bg-surface-2)',
                  borderColor: active ? 'var(--brand-teal)' : 'var(--border-hairline)',
                  color: active ? '#FFFFFF' : 'var(--ink-primary)',
                }}
              >
                {pickLang(lang, m.ar, m.en, m.fr)}
              </button>
            )
          })}
        </div>

        {/* Bridge Sub-options (Pontic vs Cantilever) + Suspended teeth display */}
        {state.connectionMode === 'bridge' && (
          <div className="space-y-2 rounded-xl border p-2.5 text-[11px]" style={{ backgroundColor: 'var(--bg-coral-tint)', borderColor: 'var(--accent-coral)' }}>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => handleBridgeSubType('pontic')}
                className="cursor-pointer rounded-lg border px-2.5 py-1.5 font-bold transition-colors"
                style={{
                  backgroundColor: state.bridgeSubType === 'pontic' ? '#B91C1C' : 'var(--bg-surface-solid)',
                  borderColor: state.bridgeSubType === 'pontic' ? '#7F1D1D' : 'var(--border-hairline)',
                  color: state.bridgeSubType === 'pontic' ? '#FFFFFF' : 'var(--ink-primary)',
                }}
              >
                {pickLang(lang, 'بونتيك (سن تحته فاضي)', 'Pontic Bridge', 'Bridge Pontic')}
              </button>
              <button
                type="button"
                onClick={() => handleBridgeSubType('cantilever')}
                className="cursor-pointer rounded-lg border px-2.5 py-1.5 font-bold transition-colors"
                style={{
                  backgroundColor: state.bridgeSubType === 'cantilever' ? '#D84315' : 'var(--bg-surface-solid)',
                  borderColor: state.bridgeSubType === 'cantilever' ? '#9A2E0E' : 'var(--border-hairline)',
                  color: state.bridgeSubType === 'cantilever' ? '#FFFFFF' : 'var(--ink-primary)',
                }}
              >
                {pickLang(lang, 'كانتليفر (معلّق طرفي)', 'Cantilever Bridge', 'Bridge Cantilever')}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px]" style={{ color: 'var(--ink-primary)' }}>
              <span>
                <strong>{pickLang(lang, 'الدعامات:', 'Abutments:', 'Piliers :')}</strong>{' '}
                <bdi dir="ltr" className="font-mono-code font-bold">{abutmentTeeth.length ? abutmentTeeth.join(', ') : '—'}</bdi>
              </span>
              <span>·</span>
              <span style={{ color: '#B91C1C' }}>
                <strong>{pickLang(lang, 'الأسنان المعلّقة:', 'Suspended:', 'Suspendues :')}</strong>{' '}
                <bdi dir="ltr" className="font-mono-code font-bold">{suspendedTeeth.length ? suspendedTeeth.join(', ') : '—'}</bdi>
              </span>
            </div>
          </div>
        )}

        {/* Exocad Tooth Role Palette (Click a role then tap teeth) */}
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {ROLE_ORDER.filter((r) => state.connectionMode === 'bridge' || (r !== 'pontic' && r !== 'cantilever')).map((roleKey) => {
            const meta = TOOTH_ROLE_META[roleKey]
            const isActive = activeBrush === roleKey
            return (
              <button
                key={roleKey}
                type="button"
                onClick={() => setActiveBrush(roleKey)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors"
                style={{
                  backgroundColor: isActive ? meta.color : 'var(--bg-surface-2)',
                  borderColor: isActive ? meta.stroke : 'var(--border-hairline)',
                  color: isActive ? meta.textColor : 'var(--ink-secondary)',
                }}
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-sm border"
                  style={{
                    backgroundColor: meta.color,
                    borderColor: isActive ? '#FFFFFF' : meta.stroke,
                  }}
                />
                <span>{pickLang(lang, meta.ar, meta.en, meta.fr)}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Live Color & Reason Notice Banner */}
      <div
        className="flex items-start gap-2.5 rounded-xl border px-3 py-2 text-[11px] leading-relaxed"
        style={{
          backgroundColor: 'var(--bg-surface-solid)',
          borderColor: activeNoticeMeta.color,
        }}
      >
        <span
          className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded-sm border"
          style={{ backgroundColor: activeNoticeMeta.color, borderColor: activeNoticeMeta.stroke }}
        />
        <div className="min-w-0 flex-1">
          {inspectedTooth ? (
            <p className="font-bold" style={{ color: 'var(--ink-primary)' }}>
              <bdi dir="ltr" className="font-mono-code me-1.5" style={{ color: activeNoticeMeta.color }}>
                #{inspectedTooth.fdi}
              </bdi>
              <span>{lang === 'ar' ? inspectedTooth.nameAr : inspectedTooth.nameEn}</span>
              {inspectedRole && (
                <span className="ms-1.5 rounded-md px-1.5 py-0.5 text-[10px]" style={{ backgroundColor: activeNoticeMeta.color, color: activeNoticeMeta.textColor }}>
                  {pickLang(lang, activeNoticeMeta.ar, activeNoticeMeta.en, activeNoticeMeta.fr)}
                </span>
              )}
            </p>
          ) : (
            <p className="font-bold" style={{ color: 'var(--ink-primary)' }}>
              {pickLang(lang, `الأداة النشطة: ${activeNoticeMeta.ar}`, `Active role: ${activeNoticeMeta.en}`, `Rôle actif : ${activeNoticeMeta.fr}`)}
            </p>
          )}
          <p className="mt-0.5" style={{ color: 'var(--ink-muted)' }}>
            {inspectedTooth && !inspectedRole
              ? pickLang(
                  lang,
                  `غير محدد حالياً — اضغط لتلوين السن بلون «${TOOTH_ROLE_META[activeBrush].ar}». ${TOOTH_ROLE_META[activeBrush].reasonAr}`,
                  `Unselected — click to mark as ${TOOTH_ROLE_META[activeBrush].en}. ${TOOTH_ROLE_META[activeBrush].reasonEn}`,
                  `Non sélectionné — cliquez pour marquer comme ${TOOTH_ROLE_META[activeBrush].fr}.`,
                )
              : pickLang(lang, activeNoticeMeta.reasonAr, activeNoticeMeta.reasonEn, activeNoticeMeta.reasonFr)}
          </p>
        </div>
      </div>

      {/* Interactive Exocad-Style 32-Tooth SVG Arch with Center Color Legend & Green Connector Dots */}
      <svg
        viewBox="0 0 380 520"
        role="group"
        aria-label="FDI 32-Tooth Interactive Exocad Odontogram"
        className="mx-auto block max-h-[410px] w-full"
      >
        <ellipse
          cx="190"
          cy="266"
          rx="116"
          ry="216"
          fill="none"
          stroke="var(--brand-teal)"
          strokeOpacity="0.22"
          strokeWidth="1.4"
          strokeDasharray="4 4"
        />
        {/* Occlusal Midline & Arch Divider */}
        <line x1="42" y1="274" x2="338" y2="274" stroke="var(--border-strong)" strokeOpacity="0.5" strokeDasharray="3 4" />
        <line x1="190" y1="18" x2="190" y2="508" stroke="var(--border-strong)" strokeOpacity="0.35" strokeDasharray="3 4" />

        {/* Anatomical Orientation Markers: Right / Left / Upper / Lower */}
        <text x="20" y="278" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--brand-teal-ink)">R</text>
        <text x="360" y="278" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--brand-teal-ink)">L</text>
        <text x="190" y="14" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="var(--ink-muted)">
          {lang === 'ar' ? 'علوي · UPPER' : 'UPPER ARCH'}
        </text>
        <text x="190" y="516" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="var(--ink-muted)">
          {lang === 'ar' ? 'سفلي · LOWER' : 'LOWER ARCH'}
        </text>

        {/* Center Exocad Color Legend (inside the arch, matching Exocad #15) */}
        <g transform="translate(124 186)">
          <rect
            x="0"
            y="0"
            width="132"
            height="156"
            rx="10"
            fill="var(--bg-surface-solid)"
            stroke="var(--border-hairline)"
            strokeWidth="1"
          />
          {ROLE_ORDER.map((roleKey, idx) => {
            const meta = TOOTH_ROLE_META[roleKey]
            const y = 16 + idx * 21
            return (
              <g key={roleKey} transform={`translate(10 ${y})`}>
                <rect x="0" y="-7" width="10" height="10" rx="2.5" fill={meta.color} stroke={meta.stroke} strokeWidth="0.8" />
                <text x="16" y="1" fontSize="8.5" fontWeight="600" fill="var(--ink-primary)">
                  {lang === 'ar' ? meta.ar : meta.en}
                </text>
              </g>
            )
          })}
          {/* Green Connector Dot Legend */}
          <g transform="translate(10 142)">
            <circle cx="5" cy="-2" r="4" fill="#22C55E" stroke="#15803D" strokeWidth="1" />
            <text x="16" y="1" fontSize="8.2" fontWeight="600" fill="var(--ink-muted)">
              {lang === 'ar' ? 'ربط متصل / جسر' : 'Connector Link'}
            </text>
          </g>
        </g>

        {/* Teeth Nodes */}
        {FDI_ARCH_LAYOUT.map((tooth) => {
          const role = state.toothRoles[tooth.fdi]
          const meta = role ? TOOTH_ROLE_META[role] : null
          const isSelected = Boolean(meta)
          const isSuspended = role === 'pontic' || role === 'cantilever'

          return (
            <g
              key={tooth.fdi}
              role="button"
              tabIndex={0}
              aria-pressed={isSelected}
              aria-label={`Tooth ${tooth.fdi}${meta ? ` - ${meta.en}` : ''}`}
              onClick={() => handleToothClick(tooth.fdi)}
              onMouseEnter={() => setHoveredTooth(tooth)}
              onMouseLeave={() => setHoveredTooth(null)}
              onFocus={() => setHoveredTooth(tooth)}
              onBlur={() => setHoveredTooth(null)}
              onKeyDown={(e) => handleKeyDown(e, tooth.fdi)}
              transform={`translate(${tooth.x} ${tooth.y})`}
              className="tooth-node"
            >
              <g className="tooth-inner">
                <g transform={`rotate(${tooth.rot})`}>
                  <rect
                    x={-tooth.rx}
                    y={-tooth.ry}
                    width={tooth.rx * 2}
                    height={tooth.ry * 2}
                    rx={tooth.kind === 'mol' ? 9 : 8}
                    ry={tooth.kind === 'mol' ? 9 : 10}
                    style={{
                      fill: meta ? meta.color : 'var(--bg-surface-solid)',
                      stroke: meta ? meta.stroke : 'var(--border-strong)',
                      strokeWidth: isSelected ? 2.2 : 1.5,
                      strokeDasharray: isSuspended ? '3 2' : undefined,
                    }}
                  />
                  {tooth.kind === 'mol' && (
                    <>
                      <line
                        x1={-tooth.rx * 0.55}
                        y1={0}
                        x2={tooth.rx * 0.55}
                        y2={0}
                        style={{ stroke: meta ? meta.textColor : 'var(--ink-subtle)', opacity: meta ? 0.35 : 0.35 }}
                        strokeWidth="1"
                      />
                      <line
                        x1={0}
                        y1={-tooth.ry * 0.55}
                        x2={0}
                        y2={tooth.ry * 0.55}
                        style={{ stroke: meta ? meta.textColor : 'var(--ink-subtle)', opacity: meta ? 0.35 : 0.35 }}
                        strokeWidth="1"
                      />
                    </>
                  )}
                  {tooth.kind === 'pre' && (
                    <line
                      x1={-tooth.rx * 0.5}
                      y1={0}
                      x2={tooth.rx * 0.5}
                      y2={0}
                      style={{ stroke: meta ? meta.textColor : 'var(--ink-subtle)', opacity: meta ? 0.35 : 0.35 }}
                      strokeWidth="1"
                    />
                  )}
                </g>
                <text
                  x="0"
                  y="3.8"
                  textAnchor="middle"
                  style={{
                    fill: meta ? meta.textColor : 'var(--ink-primary)',
                    fontSize: '10.5px',
                    fontWeight: isSelected ? 700 : 600,
                    userSelect: 'none',
                  }}
                >
                  {tooth.fdi}
                </text>
              </g>
            </g>
          )
        })}

        {/* Exocad Green Connector Dots (Rendered above teeth so always crystal clear!) */}
        {connectorDots.map((dot) => (
          <g key={dot.key} pointerEvents="none">
            <line
              x1={dot.x1}
              y1={dot.y1}
              x2={dot.x2}
              y2={dot.y2}
              stroke="#22C55E"
              strokeWidth="2.4"
              strokeOpacity="0.65"
            />
            <circle cx={dot.mx} cy={dot.my} r="4.6" fill="#22C55E" stroke="#FFFFFF" strokeWidth="1.6" />
          </g>
        ))}
      </svg>

      {/* Side Selector (Both / Right / Left) + 6 Arch & Region Buttons */}
      <div className="space-y-2 rounded-xl border p-2.5" style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-bold" style={{ color: 'var(--ink-secondary)' }}>
            {pickLang(lang, 'اختيار سريع حسب الفك والجهة:', 'Quick arch & side select:', 'Sélection rapide :')}
          </span>
          <div className="inline-flex rounded-lg border p-0.5" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
            {(
              [
                { key: 'both', ar: 'الكل (R+L)', en: 'Both (R+L)', fr: 'Tous (D+G)' },
                { key: 'right', ar: 'يمين (R)', en: 'Right (R)', fr: 'Droite (D)' },
                { key: 'left', ar: 'يسار (L)', en: 'Left (L)', fr: 'Gauche (G)' },
              ] as const
            ).map((side) => (
              <button
                key={side.key}
                type="button"
                onClick={() => setSelectedSide(side.key)}
                className="cursor-pointer rounded-md px-2.5 py-1 text-[10px] font-bold transition-colors"
                style={{
                  backgroundColor: selectedSide === side.key ? 'var(--brand-teal-solid)' : 'transparent',
                  color: selectedSide === side.key ? '#FFFFFF' : 'var(--ink-secondary)',
                }}
              >
                {pickLang(lang, side.ar, side.en, side.fr)}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {regionPresets.map((p) => (
            <button
              key={`${p.arch}-${p.region}`}
              type="button"
              onClick={() => handleRegionSelect(p.arch, p.region)}
              className="btn-surface cursor-pointer rounded-xl px-2.5 py-1.5 text-[11px] font-semibold"
            >
              {pickLang(lang, p.ar, p.en, p.fr)}
              {selectedSide !== 'both' && (
                <span className="ms-1 text-[10px]" style={{ color: 'var(--brand-teal-ink)' }}>
                  ({selectedSide === 'right' ? (lang === 'ar' ? 'يمين' : 'R') : lang === 'ar' ? 'يسار' : 'L'})
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleClear}
            className="cursor-pointer rounded-xl border border-transparent px-3 py-1 text-[11px] font-bold transition-colors hover:border-[var(--accent-coral)]"
            style={{
              backgroundColor: 'var(--bg-coral-tint)',
              color: 'var(--accent-coral-ink)',
            }}
          >
            {labels?.quickClear ?? pickLang(lang, 'مسح التحديد', 'Clear selection', 'Effacer')}
          </button>
        </div>
      </div>
    </div>
  )
}
