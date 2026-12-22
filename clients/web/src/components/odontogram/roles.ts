// What a tooth can be on the chart. Names, grouping and colours follow the job definition dental CAD users already know.

export type ToothRole =
  | 'anatomic_crown'
  | 'reduced_crown'
  | 'pontic'
  | 'reduced_pontic'
  | 'inlay'
  | 'veneer'
  | 'adjacent'
  | 'antagonist'
  | 'missing'

export interface RoleMeta {
  color: string
  ar: string
  en: string
  fr: string
  hintAr: string
  hintEn: string
  hintFr: string
  /** Made by the lab, so it counts as a unit and has a price. */
  billed: boolean
  /** Hangs over a gap instead of sitting on a prepared tooth. */
  suspended: boolean
  /** Can be joined to its neighbour. */
  connectable: boolean
}

export const ROLE_META: Record<ToothRole, RoleMeta> = {
  anatomic_crown: {
    color: '#9F00A7',
    ar: 'تاج كامل',
    en: 'Anatomic crown',
    fr: 'Couronne anatomique',
    hintAr: 'تاج بالشكل النهائي الكامل للسن',
    hintEn: 'Full-contour crown',
    hintFr: 'Couronne à contour complet',
    billed: true,
    suspended: false,
    connectable: true,
  },
  reduced_crown: {
    color: '#00695C',
    ar: 'كوبينج',
    en: 'Coping',
    fr: 'Chape',
    hintAr: 'هيكل مُصغّر، وفوقه بورسلين',
    hintEn: 'Reduced framework, leaves room for ceramic',
    hintFr: 'Armature réduite pour la céramique',
    billed: true,
    suspended: false,
    connectable: true,
  },
  pontic: {
    color: '#E0457B',
    ar: 'سن معلّق كامل',
    en: 'Anatomic pontic',
    fr: 'Pontique anatomique',
    hintAr: 'سن فوق مكان فاضي، بالشكل النهائي الكامل',
    hintEn: 'Full-contour tooth over a gap',
    hintFr: 'Dent à contour complet sur un espace édenté',
    billed: true,
    suspended: true,
    connectable: true,
  },
  reduced_pontic: {
    color: '#B51B44',
    ar: 'سن معلّق مُصغّر',
    en: 'Reduced pontic',
    fr: 'Pontique réduit',
    hintAr: 'سن فوق مكان فاضي، وفوقه بورسلين',
    hintEn: 'Tooth over a gap, leaves room for ceramic',
    hintFr: 'Dent sur un espace édenté, réduite pour la céramique',
    billed: true,
    suspended: true,
    connectable: true,
  },
  inlay: {
    color: '#1F6FC4',
    ar: 'إنلاي / أونلاي',
    en: 'Inlay / Onlay',
    fr: 'Inlay / Onlay',
    hintAr: 'حشوة معمل تغطي جزء من السن',
    hintEn: 'Lab-made filling covering part of the tooth',
    hintFr: 'Obturation partielle réalisée au laboratoire',
    billed: true,
    suspended: false,
    connectable: true,
  },
  veneer: {
    color: '#1295AD',
    ar: 'فينير',
    en: 'Veneer',
    fr: 'Facette',
    hintAr: 'قشرة على وش السن بس',
    hintEn: 'Thin shell on the front of the tooth',
    hintFr: 'Fine coque sur la face visible',
    billed: true,
    suspended: false,
    connectable: false,
  },
  adjacent: {
    color: '#FCAE1B',
    ar: 'سن مجاور',
    en: 'Adjacent tooth',
    fr: 'Dent adjacente',
    hintAr: 'سن سليم جنب الشغل، بيتعمله سكان بس',
    hintEn: 'Healthy neighbour, scanned only',
    hintFr: 'Dent voisine saine, scannée uniquement',
    billed: false,
    suspended: false,
    connectable: false,
  },
  antagonist: {
    color: '#F06400',
    ar: 'سن مقابل',
    en: 'Antagonist',
    fr: 'Antagoniste',
    hintAr: 'سن في الفك التاني، لضبط العضة',
    hintEn: 'Opposing tooth, for the bite',
    hintFr: 'Dent opposée, pour l’occlusion',
    billed: false,
    suspended: false,
    connectable: false,
  },
  missing: {
    color: '#5B6572',
    ar: 'سن مفقود',
    en: 'Missing tooth',
    fr: 'Dent absente',
    hintAr: 'مش موجود ومش هيتعوض، والجسر بيعدّي من فوقه',
    hintEn: 'Not there and not replaced; a bridge skips over it',
    hintFr: 'Absente et non remplacée ; le bridge passe au-dessus',
    billed: false,
    suspended: false,
    connectable: false,
  },
}

export interface RoleGroup {
  id: string
  ar: string
  en: string
  fr: string
  roles: ToothRole[]
}

export const ROLE_GROUPS: RoleGroup[] = [
  { id: 'crowns', ar: 'التيجان', en: 'Crowns & copings', fr: 'Couronnes et chapes', roles: ['anatomic_crown', 'reduced_crown'] },
  { id: 'pontics', ar: 'الأسنان المعلّقة', en: 'Pontics', fr: 'Pontiques', roles: ['pontic', 'reduced_pontic'] },
  { id: 'partial', ar: 'الحشوات والقشور', en: 'Inlays & veneers', fr: 'Inlays et facettes', roles: ['inlay', 'veneer'] },
  { id: 'residual', ar: 'أسنان المريض', en: 'Residual dentition', fr: 'Dentition résiduelle', roles: ['adjacent', 'antagonist', 'missing'] },
]

/** Teeth that can stand on an implant. */
export const IMPLANT_ROLES: ToothRole[] = ['anatomic_crown', 'reduced_crown']

export const ROLE_ORDER: ToothRole[] = ROLE_GROUPS.flatMap((g) => g.roles)
