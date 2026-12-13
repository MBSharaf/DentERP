import type { Lang } from '../i18n/translations'

export type LText = { ar: string; en: string; fr: string }

export function tr3(item: LText, lang: Lang): string {
  return item[lang]
}

export const NAV_ANCHORS: { id: string; label: LText }[] = [
  { id: 'features', label: { ar: 'المميزات', en: 'Features', fr: 'Fonctionnalités' } },
  { id: 'journey', label: { ar: 'رحلة الحالة', en: 'Case Journey', fr: 'Parcours' } },
  { id: 'doctor-portal', label: { ar: 'بوابة الطبيب', en: 'Doctor Portal', fr: 'Portail Dentiste' } },
  { id: 'erp-pillars', label: { ar: 'الحسابات والمخزن', en: 'ERP & Finance', fr: 'Finance & Stock' } },
  { id: 'pricing', label: { ar: 'الباقات', en: 'Pricing', fr: 'Tarifs' } },
  { id: 'faq', label: { ar: 'الأسئلة الشائعة', en: 'FAQ', fr: 'FAQ' } },
]

export const WORKFLOW_MARQUEE_STAGES: LText[] = [
  { ar: 'استلام الحالة والباركود', en: 'Case Intake & QR', fr: 'Réception & QR' },
  { ar: 'المسح الرقمي 3D', en: '3D Scanning', fr: 'Scan 3D' },
  { ar: 'تصميم CAD', en: 'CAD Design', fr: 'Conception CAD' },
  { ar: 'موافقة الطبيب بضغطة', en: 'Doctor Approval', fr: 'Validation Dentiste' },
  { ar: 'خراطة CAM / طباعة', en: 'CAM Milling / 3D Print', fr: 'Usinage CAM / Impression' },
  { ar: 'التصنيع الخارجي', en: 'External Outsourcing', fr: 'Sous-traitance' },
  { ar: 'التلبيد والبورسلين', en: 'Sintering & Layering', fr: 'Frittage & Céramique' },
  { ar: 'فحص الجودة QC', en: 'Quality Control (QC)', fr: 'Contrôle Qualité' },
  { ar: 'التغليف والتسليم', en: 'Packing & Delivery', fr: 'Emballage & Livraison' },
  { ar: 'الفواتير والمحاسبة', en: 'Invoicing & Ledger', fr: 'Facturation & Compta' },
]

export const HERO_METRICS: { value: LText; label: LText; sub: LText }[] = [
  {
    value: { ar: '32 سن', en: '32 Teeth', fr: '32 Dents' },
    label: { ar: 'مخطط FDI تفاعلي', en: 'Interactive FDI Chart', fr: 'Schéma FDI interactif' },
    sub: { ar: 'اختيار الخدمة واللون والخامة لكل سن بدقة', en: 'Service, VITA shade & material per tooth', fr: 'Service, teinte VITA et matériau par dent' },
  },
  {
    value: { ar: '100%', en: '100%', fr: '100 %' },
    label: { ar: 'مسارات إنتاج مرنة', en: 'Dynamic Workflows', fr: 'Workflows dynamiques' },
    sub: { ar: 'صمّم أقسامك ومراحل كل خدمة بالسحب والإفلات', en: 'Custom departments & drag-and-drop stages', fr: 'Départements et étapes par glisser-déposer' },
  },
  {
    value: { ar: 'ضغطة واحدة', en: '1 Tap', fr: '1 Clic' },
    label: { ar: 'رابط الطبيب على واتساب', en: 'WhatsApp Doctor Link', fr: 'Lien Dentiste WhatsApp' },
    sub: { ar: 'بدون حساب أو تحميل — متابعة واعتماد 3D فوري', en: 'No login needed — live status & 3D approval', fr: 'Sans compte — suivi live et validation 3D' },
  },
  {
    value: { ar: 'ERP كامل', en: 'Full ERP', fr: 'ERP Complet' },
    label: { ar: 'إنتاج + مخزن + محاسبة', en: 'Production + Stock + Finance', fr: 'Production + Stock + Compta' },
    sub: { ar: 'قيود مزدوجة، فواتير، بلوكات، وعمولات الفنيين', en: 'Double-entry ledger, blocks & tech payroll', fr: 'Comptabilité, blocs et paie prothésistes' },
  },
]

export interface JourneyStepItem {
  num: string
  stageBadge: LText
  title: LText
  desc: LText
  bullets: LText[]
  highlightMetric: LText
  crownStage: 0 | 1 | 2 | 3
}

export const JOURNEY_STEPS: JourneyStepItem[] = [
  {
    num: '01',
    stageBadge: { ar: 'الاستلام والتخطيط', en: 'Reception & Intake', fr: 'Réception & Planification' },
    title: {
      ar: 'سجّل الحالة في ثوانٍ — والنظام يرسم مسارها تلقائياً',
      en: 'Register a case in seconds — the system builds its exact route',
      fr: 'Enregistrez le cas en secondes — le parcours se crée automatiquement',
    },
    desc: {
      ar: 'اختر الطبيب وحدد الأسنان على مخطط 32 سن والخدمة واللون، ليحفظ النظام نسخة مستقلة من Workflow الخدمة ويطبع ملصق الباركود QR للعلبة فوراً.',
      en: 'Pick the doctor, click teeth on the 32-tooth FDI chart, choose service & VITA shade. Denttag snapshots the service workflow and prints the QR case ticket immediately.',
      fr: 'Sélectionnez le dentiste, cliquez les dents sur le schéma FDI et choisissez la teinte. Denttag fige le workflow du service et imprime l’étiquette QR.',
    },
    bullets: [
      { ar: 'تسعير مخصص لكل طبيب وخدمة تلقائياً', en: 'Automatic per-doctor & per-service pricing', fr: 'Tarification personnalisée par dentiste' },
      { ar: 'حفظ Snapshot مستقل لا يتأثر بتعديلات المستقبل', en: 'Per-case workflow snapshot unaffected by future edits', fr: 'Instantané de workflow indépendant par cas' },
      { ar: 'ملصق QR / باركود لتتبع العلبة بالموبايل', en: 'QR & barcode box labels scannable from any phone', fr: 'Étiquettes QR scannables sur mobile' },
    ],
    highlightMetric: { ar: 'وقت تسجيل الحالة: أقل من 30 ثانية', en: 'Case intake time: under 30 seconds', fr: 'Saisie d’un cas : moins de 30 s' },
    crownStage: 0,
  },
  {
    num: '02',
    stageBadge: { ar: 'التصميم الرقمي CAD', en: '3D CAD Design', fr: 'Conception CAD 3D' },
    title: {
      ar: 'التصميمات ثلاثية الأبعاد محفوظة بكل إصداراتها على الحالة',
      en: '3D designs & every revision live directly on the case',
      fr: 'Modèles 3D et chaque révision centralisés sur le cas',
    },
    desc: {
      ar: 'يرفع المصمم ملفات STL أو OBJ أو PLY أو PDF أو الصور حتى 50 ميجابايت، مع احتفاظ النظام بكل إصدار (V1, V2, V3) وسجل الملاحظات دون مسح أي نسخة قديمة.',
      en: 'Designers upload STL, OBJ, PLY, PDF, or images up to 50 MB with built-in 3D preview and immutable version history (V1, V2, V3) so nothing is ever overwritten.',
      fr: 'Importez STL, OBJ, PLY, PDF ou images jusqu’à 50 Mo avec aperçu 3D intégré et historique immuable (V1, V2, V3).',
    },
    bullets: [
      { ar: 'معاينة 3D تفاعلية داخل المتصفح بدون برامج إضافية', en: 'Interactive browser 3D viewer — zero extra software', fr: 'Visionneuse 3D intégrée sans logiciel externe' },
      { ar: 'تاريخ مستقل لكل إصدار وملاحظات المصمم', en: 'Independent revision history & designer notes', fr: 'Historique indépendant par version' },
      { ar: 'تفعيل أو تعطيل موافقة الطبيب حسب نوع الخدمة', en: 'Doctor approval toggleable per service type', fr: 'Approbation dentiste activable par service' },
    ],
    highlightMetric: { ar: 'يدعم STL · OBJ · PLY · PDF · PNG · JPG', en: 'Supports STL · OBJ · PLY · PDF · PNG · JPG', fr: 'Compatible STL · OBJ · PLY · PDF · PNG · JPG' },
    crownStage: 0,
  },
  {
    num: '03',
    stageBadge: { ar: 'بوابة الطبيب والموافقة', en: 'Doctor Approval', fr: 'Approbation Dentiste' },
    title: {
      ar: 'الطبيب يراجع التصميم ويعتمد أو يطلب تعديلاً من موبايله',
      en: 'Doctors approve or request changes right from their phone',
      fr: 'Le dentiste valide ou demande une révision sur son mobile',
    },
    desc: {
      ar: 'بضغطة واحدة على واتساب يصل الرابط الآمن للطبيب. يرى الـ 3D ومراحل الإنتاج، يعتمد التصميم فتُفتح المرحلة التالية، أو يطلب تعديلاً بصورة مرجعية فتعود الحالة تلقائياً للمصمم.',
      en: 'One tap sends the doctor’s private link on WhatsApp. They inspect 3D designs, approve to unlock milling, or request changes with a reference photo to loop cleanly back to design.',
      fr: 'Un clic envoie le lien sécurisé par WhatsApp. Le praticien valide pour lancer l’usinage ou demande une modification avec photo de référence.',
    },
    bullets: [
      { ar: 'شات مباشر مع المعمل معزول 100% عن الملاحظات الداخلية', en: 'Doctor chat 100% isolated from internal lab notes', fr: 'Messagerie isolée des notes internes du labo' },
      { ar: 'تذكيرات ذكية تلقائية بعد 24 و 48 ساعة عند تأخر الرد', en: 'Smart 24h / 48h auto-reminders for pending approvals', fr: 'Rappels automatiques après 24h et 48h' },
      { ar: '8 إعدادات خصوصية للتحكم فيما يراه أو يحمله الطبيب', en: '8 privacy toggles controlling visibility & downloads', fr: '8 réglages de confidentialité par praticien' },
    ],
    highlightMetric: { ar: 'صفر مكالمات متابعة · صفر حسابات معقدة للطبيب', en: 'Zero chase calls · Zero password friction', fr: 'Zéro appel de suivi · Zéro mot de passe' },
    crownStage: 1,
  },
  {
    num: '04',
    stageBadge: { ar: 'الإنتاج والتصنيع الخارجي', en: 'Milling, Stock & Outsourcing', fr: 'Production & Sous-traitance' },
    title: {
      ar: 'خراطة داخلية ببلوكات المعمل — أو إرسال بنود محددة لمورد خارجي',
      en: 'In-house CAM milling with block tracking — or outsource specific teeth',
      fr: 'Usinage interne avec suivi des blocs — ou sous-traitance ciblée',
    },
    desc: {
      ar: 'كل قسم يرى لوحته المستقلة والحالات المستعجلة في الأعلى. اربط البلوكات والخامات المستهلكة بكل حالة، أو أرسل أسناناً محددة لمركز خراطة خارجي برابط آمن واستلام جزئي وفحص جودة.',
      en: 'Every department works from its own live board with urgent cases pinned on top. Link zirconia blocks per case, or outsource selected teeth via an isolated vendor link with partial receiving & QC.',
      fr: 'Chaque département suit son tableau dédié avec les urgences en tête. Suivez vos blocs zircone ou sous-traitez des dents précises avec réception partielle et contrôle qualité.',
    },
    bullets: [
      { ar: 'منع تخطي المراحل الإلزامية وتسجيل كل حركة بالوقت والموظف', en: 'Mandatory stage guards + full operator audit trail', fr: 'Verrouillage des étapes obligatoires + audit complet' },
      { ar: '13 حالة لتتبع التصنيع الخارجي مع استلام جزئي', en: '13 outsourcing statuses with partial receiving support', fr: '13 statuts de sous-traitance avec réception partielle' },
      { ar: 'تنبيهات تلقائية عند انخفاض مخزون الخامات أو البلوكات', en: 'Automatic low-stock & milling-block alerts', fr: 'Alertes automatiques de stock bas et blocs' },
    ],
    highlightMetric: { ar: 'رقابة كاملة على كل بلوك زيركون وكل طلب خارجي', en: 'Full traceability on every block & vendor order', fr: 'Traçabilité totale des blocs et sous-traitants' },
    crownStage: 2,
  },
  {
    num: '05',
    stageBadge: { ar: 'الجودة، الإعادة، والحسابات', en: 'QC, Remakes & Full Accounting', fr: 'Qualité, Reprises & Comptabilité' },
    title: {
      ar: 'فحص جودة دقيق، إعادة تصنيع لسن واحد، وفواتير وعمولات تلقائية',
      en: 'Precision QC, single-tooth remakes, and automatic invoicing & payroll',
      fr: 'Contrôle qualité, reprise unitaire, facturation et paie automatiques',
    },
    desc: {
      ar: 'عند وجود مشكلة في سن واحد فقط، أنشئ Partial Remake له دون تعطيل باقي الحالة. وعند التسليم، تصدر الفواتير المجمعة بهوية معملك وتُرحّل القيود المحاسبية وعمولات الفنيين بدقة.',
      en: 'Need to redo just tooth #12? Trigger a partial item-level remake without holding back the rest. On delivery, issue lab-branded invoices, auto-post double-entry journals, and compute technician commissions.',
      fr: 'Besoin de refaire uniquement la dent 12 ? Lancez une reprise partielle. À la livraison, éditez les factures, les écritures comptables et les commissions des prothésistes.',
    },
    bullets: [
      { ar: 'تقارير Remake حسب الفني والقسم والطبيب والمورد والسبب', en: 'Remake reports by technician, department, doctor & cause', fr: 'Rapports de reprises par prothésiste, service et cause' },
      { ar: 'فواتير مفردة ومجمعة + كشوف حساب الأطباء + قيود مزدوجة', en: 'Consolidated invoices, doctor statements & double-entry ledger', fr: 'Factures groupées, relevés dentistes et grand livre' },
      { ar: 'قفل خصوصية مالي برقم سري لحماية الأرقام أمام الموظفين', en: 'PIN-protected finance privacy lock for sensitive screens', fr: 'Verrouillage financier par code PIN' },
    ],
    highlightMetric: { ar: 'اعرف أرباح معملك الحقيقية وتكلفة كل حالة بدقة 100%', en: 'Know your exact case margin & lab profitability', fr: 'Maîtrisez la rentabilité réelle de chaque cas' },
    crownStage: 3,
  },
]

export interface PlanCardItem {
  id: string
  name: LText
  bonus: LText
  oldPrice: number
  price: number
  perMonthEgp: number
  totalMonthsLabel: LText
  highlight: boolean
  badge?: LText
}

// Mirrors Denttag's real Paymob subscription catalog (25% off + bonus months)
export const PRICING_PLANS: PlanCardItem[] = [
  {
    id: 'quarterly',
    name: { ar: 'باقة 3 شهور', en: '3-Month Plan', fr: 'Forfait 3 mois' },
    bonus: { ar: '+ شهر مجاناً (4 شهور فعلياً)', en: '+ 1 month free (4 months total)', fr: '+ 1 mois offert (4 mois au total)' },
    oldPrice: 6250,
    price: 4700,
    perMonthEgp: 1175,
    totalMonthsLabel: { ar: '1,175 ج.م / شهر فعلياً', en: '1,175 EGP / effective month', fr: '1 175 EGP / mois effectif' },
    highlight: false,
  },
  {
    id: 'semiannual',
    name: { ar: 'باقة 6 شهور', en: '6-Month Plan', fr: 'Forfait 6 mois' },
    bonus: { ar: '+ شهرين مجاناً (8 شهور فعلياً)', en: '+ 2 months free (8 months total)', fr: '+ 2 mois offerts (8 mois au total)' },
    oldPrice: 12000,
    price: 9000,
    perMonthEgp: 1125,
    totalMonthsLabel: { ar: '1,125 ج.م / شهر فعلياً', en: '1,125 EGP / effective month', fr: '1 125 EGP / mois effectif' },
    highlight: false,
  },
  {
    id: 'annual',
    name: { ar: 'الباقة السنوية', en: '12-Month Plan', fr: 'Forfait Annuel' },
    bonus: { ar: '+ 3 شهور مجاناً (15 شهر فعلياً)', en: '+ 3 months free (15 months total)', fr: '+ 3 mois offerts (15 mois au total)' },
    oldPrice: 25000,
    price: 18750,
    perMonthEgp: 1250,
    totalMonthsLabel: { ar: '15 شهر كامل بخصم 25%', en: '15 full months · 25% OFF', fr: '15 mois complets · -25 %' },
    highlight: true,
    badge: { ar: 'الأكثر اختياراً والأوفر', en: 'Best Value', fr: 'Meilleur choix' },
  },
]

export const ALL_PLAN_INCLUDES: LText[] = [
  { ar: 'جميع الأقسام والـ Workflows الديناميكية بدون حدود', en: 'Unlimited custom departments & dynamic workflows', fr: 'Départements et workflows dynamiques illimités' },
  { ar: 'بوابة الطبيب بروابط واتساب + اعتماد التصميمات 3D STL', en: 'Doctor Portal WhatsApp links + 3D STL design approvals', fr: 'Portail Dentiste WhatsApp + validation 3D STL' },
  { ar: 'إدارة التصنيع الخارجي والـ Partial Remake وتقارير الجودة', en: 'External outsourcing, partial remakes & quality reports', fr: 'Sous-traitance, reprises partielles et rapports qualité' },
  { ar: 'المخزون، بلوكات الخراطة، الفواتير، المحاسبة وعمولات الفنيين', en: 'Inventory, milling blocks, invoicing, accounting & payroll', fr: 'Stock, blocs, facturation, comptabilité et paie' },
  { ar: 'استيراد أطباء CSV + تصدير النسخة الكاملة ZIP في أي وقت', en: 'UTF-8 Doctor CSV import + full tenant ZIP backup anytime', fr: 'Import CSV UTF-8 + sauvegarde ZIP complète à tout moment' },
  { ar: 'دعم فني مباشر + نسخ احتياطية يومية + ضمان استرداد 7 أيام', en: 'Direct support + daily backups + 7-day refund guarantee', fr: 'Support dédié + sauvegardes quotidiennes + garantie 7 jours' },
]

export const FAQ_ITEMS: { q: LText; a: LText }[] = [
  {
    q: {
      ar: 'هل أحتاج لتثبيت برامج معقدة أو سيرفر داخل المعمل؟',
      en: 'Do I need to install software or buy an in-house server?',
      fr: 'Dois-je installer un logiciel ou acheter un serveur ?',
    },
    a: {
      ar: 'لا على الإطلاق. دنت تاج نظام سحابي بالكامل يعمل مباشرة من أي متصفح على الكمبيوتر والتابلت والموبايل، كما يمكنك تثبيته كتطبيق (PWA) على الموبايل والكمبيوتر بضغطة واحدة.',
      en: 'Not at all. Denttag is 100% cloud-based and works in any modern browser on desktop, tablet, or mobile—plus you can install it as a fast PWA app in one tap.',
      fr: 'Pas du tout. Denttag est 100 % cloud, accessible depuis n’importe quel navigateur et installable en application PWA sur mobile et ordinateur.',
    },
  },
  {
    q: {
      ar: 'هل يحتاج الطبيب لإنشاء حساب أو حفظ كلمة مرور لمتابعة حالاته؟',
      en: 'Does the dentist need to create an account or remember a password?',
      fr: 'Le dentiste doit-il créer un compte ou retenir un mot de passe ?',
    },
    a: {
      ar: 'لا. بضغطة زر من ملف الطبيب تُنشئ له رابطاً فريداً وآمناً وتشاركه على واتساب مباشرة. يفتح الطبيب الرابط من موبايله ليرى حالاته وتصميماته الـ 3D ويعتمدها فوراً، ويمكنك إلغاء الرابط أو تجديده في أي لحظة.',
      en: 'No. Generate a unique secure portal link from the doctor’s profile and share it on WhatsApp in one tap. The doctor tracks cases and approves 3D designs right from their phone, and you can revoke or rotate the link anytime.',
      fr: 'Non. Générez un lien sécurisé unique et envoyez-le par WhatsApp en un clic. Le praticien suit ses cas et valide les designs 3D depuis son mobile, et vous pouvez révoquer le lien à tout moment.',
    },
  },
  {
    q: {
      ar: 'هل يمكنني تخصيص الأقسام ومراحل الإنتاج حسب طريقة شغل معملي؟',
      en: 'Can I customize departments and production stages to match my lab?',
      fr: 'Puis-je personnaliser les départements et étapes selon mon laboratoire ?',
    },
    a: {
      ar: 'نعم 100%. تقدر تنشئ أقسام معملك (الاستقبال، التصميم، الخراطة، البورسلين، الجودة...) وتربط كل خدمة بمسار إنتاج مختلف بالسحب والإفلات، مع تحديد المراحل الإلزامية، موافقة المدير، أو موافقة الطبيب.',
      en: 'Yes, 100%. Create your own departments, assign managers & technicians, and design a custom drag-and-drop workflow per service (e.g., Zirconia vs. Emax Veneer vs. Implant) with mandatory stages and approval gates.',
      fr: 'Oui à 100 %. Créez vos départements et construisez un workflow glisser-déposer par service avec étapes obligatoires et validations.',
    },
  },
  {
    q: {
      ar: 'هل يشمل النظام الفواتير والمحاسبة وعمولات الفنيين فعلاً؟',
      en: 'Does Denttag really include invoicing, accounting & technician payroll?',
      fr: 'Denttag inclut-il vraiment la facturation, la comptabilité et la paie ?',
    },
    a: {
      ar: 'نعم، وهذا أهم ما يميز دنت تاج عن أنظمة التتبع فقط. النظام يشمل فواتير مفردة ومجمعة بهوية معملك، قيوداً محاسبية مزدوجة تلقائية، كشوف حساب الأطباء والموردين، مخزن الخامات وبلوكات الخراطة، وحساب عمولات ومرتبات الفنيين بدقة.',
      en: 'Yes—unlike operations-only trackers, Denttag is a complete Dental Lab ERP: single & consolidated lab-branded invoices, automatic double-entry accounting, doctor & supplier ledgers, milling block inventory, and technician payroll/commissions.',
      fr: 'Oui : contrairement aux simples outils de suivi, Denttag est un ERP complet incluant factures personnalisées, comptabilité en partie double, gestion des blocs et commissions des prothésistes.',
    },
  },
  {
    q: {
      ar: 'كيف أنقل قائمة الأطباء والبيانات الموجودة عندي على إكسيل؟',
      en: 'How do I migrate my existing doctors from Excel or Google Sheets?',
      fr: 'Comment importer mes dentistes existants depuis Excel ?',
    },
    a: {
      ar: 'وفرنا معالج استيراد CSV احترافي من 9 خطوات يدعم اللغة العربية (UTF-8) بالكامل، مع معاينة البيانات، مطابقة الأعمدة، اكتشاف التكرار بدون دمج عشوائي، وتنزيل تقرير بأي أخطاء لإصلاحها فوراً.',
      en: 'Use our built-in 9-step UTF-8 CSV Doctor Import wizard with live preview, column mapping, safe duplicate detection (Skip, Update, or Import as New—never silent merging), and downloadable error reports.',
      fr: 'Utilisez notre assistant d’import CSV UTF-8 en 9 étapes avec prévisualisation, mappage des colonnes et détection intelligente des doublons.',
    },
  },
  {
    q: {
      ar: 'ما مدى أمان بيانات معملي والمرضى؟ وهل يمكنني أخذ نسخة كاملة؟',
      en: 'How secure is my lab & patient data, and can I export everything?',
      fr: 'Mes données sont-elles sécurisées et exportables à tout moment ?',
    },
    a: {
      ar: 'بيانات كل معمل معزولة تماماً على مستوى قاعدة البيانات مع صلاحيات دقيقة لكل موظف وسجل رقابة (Audit Log) وتشفير HTTPS. كما يمكنك في أي وقت تنزيل نسخة كاملة من بيانات معملك ومرفقاتك في ملف ZIP واحد بدون أي قيود.',
      en: 'Every lab is strictly isolated at the database level with granular RBAC, audit logs, PIN-locked finance views, and HTTPS encryption. And you own your data: download a complete Tenant ZIP backup (JSON, CSV & attachments) anytime.',
      fr: 'Chaque laboratoire est strictement isolé en base de données avec RBAC, journal d’audit et chiffrement HTTPS. Vous pouvez télécharger une sauvegarde ZIP complète à tout moment.',
    },
  },
  {
    q: {
      ar: 'إزاي التجربة المجانية والباقات بتشتغل؟',
      en: 'How do the free trial and plans work?',
      fr: 'Comment fonctionnent l’essai gratuit et les offres ?',
    },
    a: {
      ar: 'بعد تسجيل معملك وموافقة فريق دنت تاج بتبدأ تجربة مجانية 30 يوم بكل المميزات ومن غير كارت. بعدها تختار باقة من 3: باقة 3 شهور ومعاها شهر مجاناً، أو 6 شهور ومعاها شهرين، أو الباقة السنوية ومعاها 3 شهور مجاناً، وكلهم بخصم 25%. الدفع أونلاين عن طريق Paymob (كارت أو محفظة)، من غير تجديد تلقائي، ومع ضمان استرداد خلال 7 أيام.',
      en: 'Once our team approves your lab, you get a 30-day free trial with every feature and no card. Then pick one of 3 plans: 3 months with 1 month free, 6 months with 2 months free, or annual with 3 months free, all at 25% off. Pay online via Paymob (card or mobile wallet), with no auto-renewal and a 7-day money-back guarantee.',
      fr: 'Après validation de votre labo, vous profitez de 30 jours d’essai gratuit complet sans carte. Choisissez ensuite une des 3 offres : 3 mois + 1 offert, 6 mois + 2 offerts, ou annuel + 3 offerts, toutes à -25 %. Paiement en ligne via Paymob, sans renouvellement automatique, remboursement sous 7 jours.',
    },
  },
  {
    q: {
      ar: 'ما اللغات التي يدعمها النظام؟',
      en: 'Which languages does Denttag support?',
      fr: 'Quelles langues sont prises en charge ?',
    },
    a: {
      ar: 'يدعم دنت تاج العربية (RTL) والإنجليزية (LTR) والفرنسية (LTR) بالكامل داخل لوحة التحكم وبوابة الطبيب وبوابة المورد، ويمكن لكل مستخدم التبديل بينها في لحظة.',
      en: 'Denttag natively supports Arabic (RTL), English (LTR), and French (LTR) across the entire ERP, Doctor Portal, and Supplier Share views—switchable in one click.',
      fr: 'Denttag prend en charge nativement l’arabe (RTL), l’anglais (LTR) et le français (LTR) sur l’ensemble de l’ERP et des portails externes.',
    },
  },
]
