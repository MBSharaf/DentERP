import type { Lang } from '../i18n/translations'

/**
 * Public policy documents shown at /legal/<slug>.
 * Drafted for Egyptian law (PDPL 151/2020 + its 2025 executive regulations, Consumer Protection Law 181/2018).
 * This is a working draft: have a lawyer review it before relying on it.
 */
export type LegalSlug = 'terms' | 'privacy' | 'refund' | 'acceptable-use' | 'cookies' | 'data-security'

export interface LegalSection {
  heading: string
  paragraphs?: string[]
  bullets?: string[]
}

export type LegalLocalized<T> = { ar: T; en: T; fr?: T }

export function pickLegal<T>(map: LegalLocalized<T>, lang: Lang): T {
  if (lang === 'ar') return map.ar
  if (lang === 'fr') return map.fr ?? map.en
  return map.en
}

export interface LegalDoc {
  slug: LegalSlug
  title: LegalLocalized<string>
  summary: LegalLocalized<string>
  sections: LegalLocalized<LegalSection[]>
}

export const LEGAL_VERSION = '2026-12-v3'
export const LEGAL_UPDATED_AT = '2026-12-07'

export const SUPPORT_EMAIL = 'support@denttag.com'
export const SUPPORT_PHONE = '01024549574'
/** Subscriptions are paid by InstaPay or mobile wallet to this number. */
export const PAYMENT_PHONE = SUPPORT_PHONE
/** International form of SUPPORT_PHONE for tel: and WhatsApp links. */
export const SUPPORT_PHONE_INTL = '+201024549574'
export const OFFICE_ADDRESS: Record<Lang, string> = {
  ar: '3 محمد عثمان - إبراهيم عواد - حدائق المعادي',
  en: '3 Mohamed Othman St., Ibrahim Awad, Hadayek El Maadi, Cairo',
  fr: '3 rue Mohamed Othman, Hadayek El Maadi, Le Caire',
}
/** Google Maps search for the office address. */
export const OFFICE_MAP_URL = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${OFFICE_ADDRESS.ar}، القاهرة`)}`

const contactLineAr = `للتواصل: ${SUPPORT_EMAIL} أو ${SUPPORT_PHONE}، أو من صفحة "تواصل معنا".`
const contactLineEn = `Contact: ${SUPPORT_EMAIL} or ${SUPPORT_PHONE}, or the "Contact us" page.`

export const LEGAL_DOCS: LegalDoc[] = [
  {
    slug: 'terms',
    title: { ar: 'الشروط والأحكام', en: 'Terms of Service', fr: 'Conditions d’utilisation' },
    summary: {
      ar: 'القواعد التي تحكم استخدام معملك لمنصة دنت تاج: الاشتراك، الفترة التجريبية، الملكية، والمسؤولية.',
      en: 'The rules for using Denttag: subscription, free trial, ownership and liability.',
    },
    sections: {
      ar: [
        {
          heading: '1. من نحن ونطاق الخدمة',
          paragraphs: [
            'دنت تاج (Denttag) منصة سحابية لإدارة معامل الأسنان: استلام الحالات، متابعة الإنتاج، المرفقات الرقمية، ملفات الأطباء، الفواتير، والمحاسبة. باستخدامك للمنصة أو تسجيل معمل عليها فأنت توافق على هذه الشروط.',
            'نمنح المعمل المسجَّل ترخيص استخدام غير حصري وغير قابل للتحويل طوال مدة اشتراكه المفعّل.',
          ],
        },
        {
          heading: '2. الحساب والتسجيل',
          bullets: [
            'يلتزم صاحب المعمل بصحة البيانات المسجلة (اسم المعمل، رقم الموبايل، البريد الإلكتروني).',
            'يخضع كل معمل جديد لمراجعة وموافقة إدارة المنصة قبل التفعيل.',
            'صاحب المعمل مسؤول عن حسابات موظفيه وصلاحياتهم وعن سرية كلمات المرور.',
          ],
        },
        {
          heading: '3. الفترة التجريبية والباقات والدفع',
          bullets: [
            'فترة تجريبية مجانية واحدة لكل معمل مدتها 30 يوماً تبدأ من تاريخ الموافقة، ويُحظر فتح حسابات متكررة للاستفادة منها.',
            'الباقات المتاحة: 4,700 ج.م لـ 3 شهور + شهر مجاناً، 9,000 ج.م لـ 6 شهور + شهرين مجاناً، 18,750 ج.م لسنة + 3 شهور مجاناً. الأسعار المعروضة داخل النظام وقت الدفع هي المعتمدة.',
            'الدفع أونلاين فقط عبر بوابة Paymob المرخّصة (كروت بنكية ومحافظ إلكترونية)، ويُفعَّل الاشتراك تلقائياً فور تأكيد Paymob للدفع. بيانات الكارت تُدخَل على صفحة Paymob الآمنة ولا تمر على خوادمنا ولا نحتفظ بها.',
            'لا يوجد تجديد تلقائي. عند انتهاء الاشتراك يُقفل النظام حتى التجديد، ويمكن طلب مهلة واحدة حتى 7 أيام تخضع لموافقة الإدارة.',
            'الاسترداد والإلغاء تحكمهما "سياسة الاسترداد والإلغاء".',
          ],
        },
        {
          heading: '4. ملكية البيانات',
          paragraphs: [
            'كل بيانات المعمل (الأطباء، الحالات، المرضى، الملفات، الفواتير، الحسابات) ملك للمعمل وحده، ومعزولة عن باقي المعامل على مستوى قاعدة البيانات. يمكنك تصديرها في أي وقت بصيغ Excel و PDF.',
            'المعمل هو "المتحكم" في بيانات المرضى والأطباء التي يُدخلها، ومنصة دنت تاج "معالج" لها نيابةً عنه وفق "سياسة الخصوصية".',
          ],
        },
        {
          heading: '5. الملكية الفكرية',
          paragraphs: [
            'المنصة وبرمجياتها وتصميمها وعلامتها التجارية مملوكة لنا. لا يجوز نسخها أو إعادة بيعها أو الهندسة العكسية لها.',
          ],
        },
        {
          heading: '6. حدود المسؤولية',
          bullets: [
            'نبذل عناية الشخص الحريص لتوفير الخدمة باستمرار، مع نسخ احتياطية يومية، لكن لا نضمن خلوها التام من الأعطال أو التوقف للصيانة.',
            'المنصة أداة إدارية وليست أداة تشخيص طبي؛ القرارات الفنية والطبية مسؤولية المعمل والطبيب.',
            'في حدود ما يسمح به القانون، لا تتجاوز مسؤوليتنا قيمة ما دفعه المعمل خلال آخر 3 شهور اشتراك.',
          ],
        },
        {
          heading: '7. الإيقاف والإنهاء',
          paragraphs: [
            'يجوز لنا إيقاف الحساب عند مخالفة "سياسة الاستخدام المقبول" أو عدم السداد. يجوز للمعمل إلغاء حسابه في أي وقت، ونحتفظ ببياناته 60 يوماً بعد الإلغاء لتمكينه من التصدير ثم نحذفها نهائياً.',
          ],
        },
        {
          heading: '8. التعديلات والقانون الحاكم',
          paragraphs: [
            'قد نعدّل هذه الشروط، ونُخطر المعامل بأي تغيير جوهري داخل النظام قبل سريانه. تخضع هذه الشروط لقوانين جمهورية مصر العربية، وتختص محاكم القاهرة بأي نزاع.',
            contactLineAr,
          ],
        },
      ],
      en: [
        {
          heading: '1. Who we are and the service',
          paragraphs: [
            'Denttag is a cloud platform for dental laboratories: case intake, production tracking, digital attachments, doctor records, invoicing and accounting. By using the platform or registering a lab you accept these terms.',
            'We grant each registered lab a non-exclusive, non-transferable license for as long as its subscription is active.',
          ],
        },
        {
          heading: '2. Accounts and registration',
          bullets: [
            'The lab owner must register accurate details (lab name, mobile number, email).',
            'Every new lab is reviewed and approved by the platform team before activation.',
            'The lab owner is responsible for staff accounts, their permissions, and password secrecy.',
          ],
        },
        {
          heading: '3. Free trial, plans and payment',
          bullets: [
            'One 30-day free trial per lab, starting on approval. Opening repeat accounts to reuse the trial is prohibited.',
            'Plans: 4,700 EGP for 3 months + 1 free, 9,000 EGP for 6 months + 2 free, 18,750 EGP for 12 months + 3 free. The price shown in the app at payment time applies.',
            'Payment is online only, through the licensed Paymob gateway (bank cards and mobile wallets). The subscription activates automatically as soon as Paymob confirms the payment. Card details are entered on the secure Paymob page; they never reach our servers and we never store them.',
            'There is no auto-renewal. An expired workspace locks until renewed; one grace period of up to 7 days may be requested, subject to approval.',
            'Refunds and cancellation follow the Refund & Cancellation Policy.',
          ],
        },
        {
          heading: '4. Data ownership',
          paragraphs: [
            "All lab data (doctors, cases, patients, files, invoices, ledgers) belongs to the lab alone and is isolated from other labs at the database level. You can export it at any time as Excel or PDF.",
            'The lab is the controller of the patient and doctor data it enters; Denttag processes it on the lab\'s behalf as described in the Privacy Policy.',
          ],
        },
        {
          heading: '5. Intellectual property',
          paragraphs: ['The platform, its software, design and brand are ours. Copying, reselling or reverse engineering them is not allowed.'],
        },
        {
          heading: '6. Limitation of liability',
          bullets: [
            'We take reasonable care to keep the service available, with daily backups, but cannot guarantee it is free of faults or maintenance downtime.',
            'Denttag is a management tool, not a medical diagnostic tool; technical and clinical decisions remain with the lab and the doctor.',
            'To the extent the law allows, our liability is capped at the fees the lab paid in the last 3 months.',
          ],
        },
        {
          heading: '7. Suspension and termination',
          paragraphs: [
            'We may suspend an account for breaching the Acceptable Use Policy or for non-payment. A lab may close its account at any time; we keep its data for 60 days after cancellation so it can export it, then delete it permanently.',
          ],
        },
        {
          heading: '8. Changes and governing law',
          paragraphs: [
            'We may update these terms and will notify labs in the app before any material change takes effect. These terms are governed by the laws of the Arab Republic of Egypt, and the courts of Cairo have jurisdiction.',
            contactLineEn,
          ],
        },
      ],
    },
  },
  {
    slug: 'privacy',
    title: { ar: 'سياسة الخصوصية', en: 'Privacy Policy', fr: 'Politique de confidentialité' },
    summary: {
      ar: 'ما البيانات التي نعالجها ولماذا، ومن يصل إليها، وحقوقك وفق قانون حماية البيانات الشخصية رقم 151 لسنة 2020.',
      en: 'What data we process and why, who can access it, and your rights under Egypt\'s Personal Data Protection Law No. 151 of 2020.',
    },
    sections: {
      ar: [
        {
          heading: '1. أدوارنا وفق القانون',
          paragraphs: [
            'نلتزم بقانون حماية البيانات الشخصية المصري رقم 151 لسنة 2020 ولائحته التنفيذية.',
            'بالنسبة لبيانات المرضى والأطباء التي يُدخلها المعمل، المعمل هو "المتحكم" ومنصة دنت تاج "المعالج" الذي يعالجها بناءً على تعليمات المعمل فقط. بالنسبة لبيانات حساب المعمل والمستخدمين ورسائل التواصل، نحن "المتحكم".',
          ],
        },
        {
          heading: '2. البيانات التي نعالجها',
          bullets: [
            'بيانات المعمل وصاحبه: الاسم، رقم الموبايل، البريد الإلكتروني، المحافظة والمدينة.',
            'بيانات المستخدمين: الاسم، البريد، الدور والصلاحيات، وسجل الدخول والعمليات (Audit Log).',
            'بيانات الأطباء والعيادات وأسماء المرضى وتفاصيل الحالات وملفات المسح الرقمي (STL/OBJ/PLY/صور/PDF). بيانات المرضى بيانات صحية "حساسة" ونعاملها بأعلى درجات الحماية.',
            'البيانات المالية: الفواتير، المدفوعات، المصروفات، وسجل دفعات الاشتراك (المبلغ والباقة ورقم العملية لدى Paymob، بدون أي بيانات كروت).',
            'بيانات تقنية: عنوان IP ونوع المتصفح لأغراض الأمان والحد من الهجمات.',
            'رسائل نموذج "تواصل معنا": الاسم ووسيلة التواصل ونص الرسالة.',
          ],
        },
        {
          heading: '3. لماذا نعالجها',
          bullets: [
            'تشغيل الخدمة التي اشتركت فيها (تنفيذ العقد).',
            'الأمان ومنع الاحتيال وتتبع الأعطال.',
            'الفوترة وتحصيل الاشتراكات.',
            'الرد على استفساراتك ورسائل الدعم.',
            'لا نستخدم بيانات المرضى لأي غرض إعلاني أو تسويقي، ولا نبيع أي بيانات لأي طرف.',
          ],
        },
        {
          heading: '4. من يصل إلى البيانات',
          bullets: [
            'مستخدمو معملك فقط، كلٌّ حسب صلاحياته، والطبيب يرى حالاته فقط عبر بوابة الأطباء.',
            'فريق المنصة عند الضرورة للدعم الفني أو الأمان، وكل وصول مُسجَّل.',
            'مقدمو خدمات نعتمد عليهم كمعالجين فرعيين: مزود الاستضافة السحابية وقاعدة البيانات، وخدمة Sentry لتتبع الأعطال (تستقبل معرّفات تقنية فقط دون أسماء أو أرقام أو بيانات مرضى، وخوادمها في ألمانيا داخل الاتحاد الأوروبي)، وبوابة الدفع Paymob لمعالجة دفع الاشتراكات (تستقبل اسم صاحب الحساب وبريده وموبايله وقيمة الباقة فقط).',
            'الجهات الرسمية إذا ألزمنا القانون بذلك.',
          ],
        },
        {
          heading: '5. نقل البيانات خارج مصر',
          paragraphs: [
            'قد تُعالج بعض البيانات التقنية خارج مصر (مثل خدمة تتبع الأعطال في ألمانيا). نقصر ذلك على أقل قدر لازم، ونلتزم بالضوابط والتراخيص التي يقررها مركز حماية البيانات الشخصية لنقل البيانات عبر الحدود.',
          ],
        },
        {
          heading: '6. مدة الاحتفاظ',
          bullets: [
            'بيانات المعمل طوال مدة الاشتراك، ثم 60 يوماً بعد الإلغاء للتصدير، ثم تُحذف نهائياً.',
            'السجلات المالية قد يُحتفظ بها المدة التي تفرضها القوانين المحاسبية.',
            'رسائل "تواصل معنا" حتى 12 شهراً ما لم تتحول لعلاقة تعاقدية.',
          ],
        },
        {
          heading: '7. حقوقك',
          paragraphs: [
            'يحق لك وفق القانون: العلم بالبيانات المحفوظة عنك والاطلاع عليها، تصحيحها أو تحديثها، طلب محوها، الاعتراض على معالجتها أو تقييدها، والعدول عن موافقتك. لأصحاب البيانات من المرضى: يُرجى التوجه أولاً للمعمل بصفته المتحكم، وسنساعده في تنفيذ طلبك.',
            'نرد على الطلبات خلال المدة التي يحددها القانون، ويحق لك تقديم شكوى إلى مركز حماية البيانات الشخصية.',
          ],
        },
        {
          heading: '8. خرق البيانات',
          paragraphs: [
            'في حالة حدوث خرق يمس بيانات شخصية، نُخطر المعمل المتأثر ومركز حماية البيانات الشخصية خلال 72 ساعة من علمنا به، مع بيان طبيعته والإجراءات المتخذة.',
          ],
        },
        {
          heading: '9. التواصل',
          paragraphs: [contactLineAr],
        },
      ],
      en: [
        {
          heading: '1. Our roles under the law',
          paragraphs: [
            "We comply with Egypt's Personal Data Protection Law No. 151 of 2020 and its executive regulations.",
            'For patient and doctor data that a lab enters, the lab is the controller and Denttag is the processor, acting only on the lab\'s instructions. For lab account, user and contact-form data, we are the controller.',
          ],
        },
        {
          heading: '2. Data we process',
          bullets: [
            'Lab and owner details: name, mobile number, email, governorate and city.',
            'User data: name, email, role and permissions, and sign-in and activity history (audit log).',
            'Doctors, clinics, patient names, case details and digital scan files (STL/OBJ/PLY/images/PDF). Patient data is sensitive health data and gets the strongest protection.',
            'Financial data: invoices, payments, expenses and subscription payment records (amount, plan and Paymob transaction number, never card details).',
            'Technical data: IP address and browser type, for security and abuse prevention.',
            'Contact-form messages: name, contact details and message text.',
          ],
        },
        {
          heading: '3. Why we process it',
          bullets: [
            'To run the service you subscribed to (performing the contract).',
            'Security, fraud prevention and fault tracking.',
            'Billing and subscription collection.',
            'Answering your questions and support requests.',
            'We never use patient data for advertising or marketing, and we never sell any data.',
          ],
        },
        {
          heading: '4. Who can access the data',
          bullets: [
            "Your lab's users only, each within their permissions; a doctor sees only their own cases through the doctor portal.",
            'The platform team when needed for support or security; every access is logged.',
            'Sub-processors we rely on: our cloud hosting and database provider, Sentry for error tracking (it receives technical ids only, never names, phone numbers or patient data; its servers are in Germany, in the EU), and the Paymob payment gateway to process subscription payments (it receives only the name, email and mobile of the account holder, and the plan amount).',
            'Authorities, where the law requires it.',
          ],
        },
        {
          heading: '5. Transfers outside Egypt',
          paragraphs: [
            'Some technical data may be processed outside Egypt (for example error tracking in Germany). We keep this to the minimum needed and follow the controls and licences that the Personal Data Protection Centre sets for cross-border transfers.',
          ],
        },
        {
          heading: '6. Retention',
          bullets: [
            'Lab data for the life of the subscription, then 60 days after cancellation for export, then permanent deletion.',
            'Financial records may be kept for as long as accounting laws require.',
            'Contact-form messages for up to 12 months unless they lead to a contract.',
          ],
        },
        {
          heading: '7. Your rights',
          paragraphs: [
            'Under the law you may: know what data we hold about you and access it, correct or update it, ask for it to be erased, object to or restrict its processing, and withdraw your consent. Patients should first contact the lab, as the controller; we will help the lab fulfil the request.',
            'We answer requests within the period the law sets, and you may complain to the Personal Data Protection Centre.',
          ],
        },
        {
          heading: '8. Data breaches',
          paragraphs: [
            'If a breach affects personal data, we notify the affected lab and the Personal Data Protection Centre within 72 hours of becoming aware of it, describing its nature and the measures taken.',
          ],
        },
        {
          heading: '9. Contact',
          paragraphs: [contactLineEn],
        },
      ],
    },
  },
  {
    slug: 'refund',
    title: { ar: 'سياسة الاسترداد والإلغاء', en: 'Refund & Cancellation Policy', fr: 'Politique de remboursement' },
    summary: {
      ar: 'متى يحق لك استرداد قيمة الاشتراك، وكيف تلغيه.',
      en: 'When you can get your subscription fee back, and how to cancel.',
    },
    sections: {
      ar: [
        {
          heading: '1. الفترة التجريبية',
          paragraphs: ['الفترة التجريبية (30 يوماً) مجانية بالكامل ولا تتطلب أي دفع، فجرّب النظام جيداً قبل الاشتراك.'],
        },
        {
          heading: '2. ضمان استرداد خلال 7 أيام',
          bullets: [
            'يحق لك استرداد كامل قيمة أول باقة مدفوعة إذا طلبت الإلغاء خلال 7 أيام من تاريخ تفعيلها.',
            'بعد 7 أيام لا تُسترد قيمة المدة المتبقية من الباقة، ويستمر عمل الحساب حتى نهايتها.',
            'الأشهر المجانية المضافة للباقة والخصومات وأكواد الترويج ليس لها قيمة نقدية ولا تُسترد.',
          ],
        },
        {
          heading: '3. كيفية طلب الاسترداد',
          bullets: [
            `أرسل الطلب من صفحة "تواصل معنا" أو إلى ${SUPPORT_EMAIL} مع اسم المعمل ورقم عملية الدفع (يظهر في صفحة «الاشتراك والمدفوعات»).`,
            'نراجع الطلب ونرد خلال 3 أيام عمل، ونرد المبلغ عبر Paymob لنفس الكارت أو المحفظة اللي اتدفع منها خلال 14 يوماً من الموافقة.',
            'لا نخصم أي رسوم من جانبنا؛ مدة ظهور المبلغ في حسابك تعتمد على البنك أو المحفظة.',
          ],
        },
        {
          heading: '4. الإلغاء',
          paragraphs: [
            'لا يوجد تجديد تلقائي، فلن يُخصم منك أي مبلغ دون أن تدفع بنفسك. يمكنك التوقف ببساطة عن التجديد، أو طلب إغلاق الحساب. نحتفظ ببياناتك 60 يوماً بعد الإلغاء لتتمكن من تصديرها.',
          ],
        },
        {
          heading: '5. أعطال من جانبنا',
          paragraphs: [
            'إذا تعذّر عليك استخدام الخدمة لفترة طويلة بسبب عطل من جانبنا، نعوضك بأيام إضافية على اشتراكك تعادل مدة التوقف على الأقل.',
          ],
        },
      ],
      en: [
        {
          heading: '1. Free trial',
          paragraphs: ['The 30-day trial is completely free and needs no payment, so try the system fully before you subscribe.'],
        },
        {
          heading: '2. 7-day money-back guarantee',
          bullets: [
            'You can get a full refund of your first paid plan if you ask to cancel within 7 days of its activation.',
            'After 7 days the remaining period is not refunded, and the account keeps working until the plan ends.',
            'Free months included in a plan, discounts and promo codes have no cash value and are not refunded.',
          ],
        },
        {
          heading: '3. How to request a refund',
          bullets: [
            `Send the request from the "Contact us" page or to ${SUPPORT_EMAIL} with your lab name and the payment number (shown on the Subscription & payments page).`,
            'We review it and reply within 3 working days, and refund through Paymob to the same card or wallet within 14 days of approval.',
            'We deduct no fees of our own; how long the money takes to show depends on your bank or wallet.',
          ],
        },
        {
          heading: '4. Cancellation',
          paragraphs: [
            'There is no auto-renewal, so nothing is ever charged without you paying yourself. You can simply not renew, or ask to close the account. We keep your data for 60 days after cancellation so you can export it.',
          ],
        },
        {
          heading: '5. Outages on our side',
          paragraphs: [
            'If you cannot use the service for an extended period because of a fault on our side, we add free days to your subscription at least equal to the downtime.',
          ],
        },
      ],
    },
  },
  {
    slug: 'acceptable-use',
    title: { ar: 'سياسة الاستخدام المقبول', en: 'Acceptable Use Policy', fr: 'Politique d’utilisation acceptable' },
    summary: {
      ar: 'ما هو مسموح وممنوع عند استخدام المنصة، حمايةً لك ولباقي المعامل.',
      en: 'What is and is not allowed on the platform, to protect you and other labs.',
    },
    sections: {
      ar: [
        {
          heading: '1. الاستخدام المسموح',
          paragraphs: ['استخدم المنصة لإدارة أعمال معمل الأسنان الخاص بك فقط، وبما يتوافق مع القوانين المصرية وأخلاقيات المهنة.'],
        },
        {
          heading: '2. ممنوع',
          bullets: [
            'محاولة الوصول لبيانات معمل آخر أو تجاوز الصلاحيات أو اختبار ثغرات النظام دون إذن كتابي منا.',
            'رفع ملفات تنفيذية أو برمجيات خبيثة أو ملفات أكبر من 50 ميجابايت.',
            'مشاركة حساب واحد بين عدة أشخاص؛ أنشئ حساباً لكل موظف بصلاحياته.',
            'إدخال بيانات مرضى دون سند قانوني أو دون موافقة لازمة.',
            'إغراق النظام بطلبات آلية (Scraping أو Bots) أو أي استخدام يضر بأداء الخدمة.',
            'إعادة بيع الخدمة أو تأجيرها لطرف آخر.',
            'استخدام المنصة لإرسال محتوى مسيء أو مخالف للقانون.',
          ],
        },
        {
          heading: '3. الإبلاغ عن ثغرة',
          paragraphs: [`إذا اكتشفت ثغرة أمنية، أبلغنا على ${SUPPORT_EMAIL} ولا تستغلها ولا تنشرها قبل إصلاحها. نقدّر الإبلاغ المسؤول.`],
        },
        {
          heading: '4. الإجراءات عند المخالفة',
          paragraphs: ['قد نُنذر الحساب أو نوقفه مؤقتاً أو نهائياً حسب جسامة المخالفة، مع حفظ حق المعمل في تصدير بياناته المشروعة.'],
        },
      ],
      en: [
        {
          heading: '1. Allowed use',
          paragraphs: ["Use the platform only to run your own dental lab's business, in line with Egyptian law and professional ethics."],
        },
        {
          heading: '2. Not allowed',
          bullets: [
            "Trying to reach another lab's data, bypassing permissions, or probing for vulnerabilities without our written permission.",
            'Uploading executables, malware, or files larger than 50 MB.',
            'Sharing one account between several people; create an account for each staff member with their own permissions.',
            'Entering patient data without a legal basis or the required consent.',
            'Flooding the system with automated requests (scraping, bots) or any use that degrades the service.',
            'Reselling or renting the service to others.',
            'Using the platform to send abusive or unlawful content.',
          ],
        },
        {
          heading: '3. Reporting a vulnerability',
          paragraphs: [`If you find a security issue, report it to ${SUPPORT_EMAIL}; do not exploit or publish it before it is fixed. We appreciate responsible disclosure.`],
        },
        {
          heading: '4. What happens on a breach',
          paragraphs: ["We may warn, suspend or close the account depending on the severity, while keeping the lab's right to export its legitimate data."],
        },
      ],
    },
  },
  {
    slug: 'cookies',
    title: { ar: 'سياسة ملفات الارتباط والتخزين المحلي', en: 'Cookies & Local Storage Policy', fr: 'Politique des cookies' },
    summary: {
      ar: 'نستخدم التخزين المحلي في متصفحك لتشغيل النظام فقط، بلا أي تتبع إعلاني.',
      en: 'We use your browser\'s local storage only to run the system, with no ad tracking.',
    },
    sections: {
      ar: [
        {
          heading: '1. ماذا نخزّن في متصفحك',
          bullets: [
            'جلسة الدخول (Token) لتبقى مسجلاً دون إعادة إدخال كلمة المرور في كل مرة.',
            'تفضيلات بسيطة مثل قفل الشاشة المالية وإخفاء التنبيهات التي أغلقتها.',
            'ملفات التطبيق المخزّنة مؤقتاً (PWA) ليعمل النظام بسرعة ويمكن تثبيته على جهازك.',
          ],
        },
        {
          heading: '2. ما لا نستخدمه',
          paragraphs: ['لا نستخدم ملفات ارتباط إعلانية، ولا أدوات تتبع من أطراف ثالثة للتسويق، ولا نبيع أي بيانات تصفح.'],
        },
        {
          heading: '3. تتبع الأعطال',
          paragraphs: ['عند تفعيل خدمة تتبع الأعطال (Sentry) فهي ترسل تفاصيل الخطأ التقني مع معرّفات فقط، دون تسجيل للشاشة ودون أسماء أو بيانات مرضى.'],
        },
        {
          heading: '4. التحكم',
          paragraphs: ['يمكنك مسح بيانات الموقع من إعدادات المتصفح في أي وقت، أو تسجيل الخروج لحذف الجلسة. مسحها سيطلب منك تسجيل الدخول مجدداً.'],
        },
      ],
      en: [
        {
          heading: '1. What we store in your browser',
          bullets: [
            'Your sign-in session token, so you stay signed in without retyping your password.',
            'Small preferences such as the finance screen lock and alerts you dismissed.',
            'Cached app files (PWA) so the system loads fast and can be installed on your device.',
          ],
        },
        {
          heading: "2. What we don't use",
          paragraphs: ['No advertising cookies, no third-party marketing trackers, and we never sell browsing data.'],
        },
        {
          heading: '3. Error tracking',
          paragraphs: ['When error tracking (Sentry) is enabled, it sends technical error details with ids only: no screen recording, no names, no patient data.'],
        },
        {
          heading: '4. Your control',
          paragraphs: ['You can clear site data from your browser settings at any time, or sign out to remove the session. Clearing it means you will need to sign in again.'],
        },
      ],
    },
  },
  {
    slug: 'data-security',
    title: { ar: 'سياسة أمن البيانات', en: 'Data Security Policy', fr: 'Sécurité des données' },
    summary: {
      ar: 'كيف نحمي بيانات معملك ومرضاك تقنياً وإدارياً.',
      en: "How we protect your lab's and patients' data, technically and organisationally.",
    },
    sections: {
      ar: [
        {
          heading: '1. العزل بين المعامل',
          paragraphs: ['كل سجل في قاعدة البيانات مرتبط بمعمله، ويُطبَّق فلتر إلزامي على كل استعلام بحيث لا يرى أي معمل بيانات معمل آخر، مع اختبارات آلية تتحقق من ذلك قبل كل إصدار.'],
        },
        {
          heading: '2. التشفير وحماية الدخول',
          bullets: [
            'كل الاتصالات مشفرة عبر HTTPS / TLS.',
            'كلمات المرور محفوظة بتشفير أحادي الاتجاه (PBKDF2)، ولا يستطيع أحد قراءتها حتى فريق المنصة.',
            'جلسات دخول قصيرة العمر مع إمكانية إنهاء جلسات أي موظف فوراً.',
            'حد لعدد محاولات الدخول لمنع التخمين.',
          ],
        },
        {
          heading: '3. الصلاحيات والرقابة',
          bullets: [
            'صلاحيات تفصيلية لكل دور (فني، محاسب، استقبال...) يحددها صاحب المعمل.',
            'سجل رقابة (Audit Log) غير قابل للتعديل لكل العمليات الحساسة.',
            'قفل إضافي اختياري للشاشات المالية.',
          ],
        },
        {
          heading: '4. الملفات',
          paragraphs: ['يُفحص نوع كل ملف مرفوع من محتواه الفعلي وليس من امتداده فقط، والحد الأقصى 50 ميجابايت، ولا يُحمَّل أي ملف إلا بعد التحقق من صلاحية الطالب.'],
        },
        {
          heading: '5. النسخ الاحتياطي واستمرارية العمل',
          paragraphs: ['نسخ احتياطية يومية مشفرة لقاعدة البيانات والملفات، مع مراقبة مستمرة لصحة النظام وتنبيه فوري عند الأعطال.'],
        },
        {
          heading: '6. الاستجابة للحوادث',
          paragraphs: ['عند أي حادث أمني نحتويه فوراً ونحقق في سببه، ونُخطر المعامل المتأثرة ومركز حماية البيانات الشخصية خلال 72 ساعة، ونطبّق إجراءات تمنع تكراره.'],
        },
        {
          heading: '7. التواصل',
          paragraphs: [contactLineAr],
        },
      ],
      en: [
        {
          heading: '1. Isolation between labs',
          paragraphs: ["Every database record belongs to its lab, and a mandatory filter on every query stops any lab from seeing another lab's data. Automated tests check this before every release."],
        },
        {
          heading: '2. Encryption and sign-in protection',
          bullets: [
            'All traffic is encrypted with HTTPS / TLS.',
            'Passwords are stored as one-way hashes (PBKDF2); nobody can read them, not even the platform team.',
            "Short-lived sessions, and you can end any staff member's sessions immediately.",
            'Sign-in attempts are rate limited to stop guessing.',
          ],
        },
        {
          heading: '3. Permissions and audit',
          bullets: [
            'Detailed permissions per role (technician, accountant, reception...) set by the lab owner.',
            'A tamper-proof audit log of every sensitive action.',
            'An optional extra lock on finance screens.',
          ],
        },
        {
          heading: '4. Files',
          paragraphs: ["Each upload is checked by its actual content, not just its extension, with a 50 MB limit, and a file is served only after checking the requester's permission."],
        },
        {
          heading: '5. Backups and continuity',
          paragraphs: ['Encrypted daily backups of the database and files, with continuous health monitoring and instant alerts on faults.'],
        },
        {
          heading: '6. Incident response',
          paragraphs: ['On any security incident we contain it immediately, investigate the cause, notify affected labs and the Personal Data Protection Centre within 72 hours, and put measures in place to prevent it recurring.'],
        },
        {
          heading: '7. Contact',
          paragraphs: [contactLineEn],
        },
      ],
    },
  },
]

export function findLegalDoc(slug: string): LegalDoc | undefined {
  return LEGAL_DOCS.find((d) => d.slug === slug)
}
