// The odontogram's data: tooth roles, connection modes, and how the state is saved and read back.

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
