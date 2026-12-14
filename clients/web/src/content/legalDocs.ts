import type { Lang } from '../i18n/translations'

/**
 * Public policy documents shown at /legal/<slug>.
 * Drafted for Egyptian law: Personal Data Protection Law 151/2020 and its executive regulations,
 * the Civil Code (contracts, liability limits under art. 217), the Consumer Protection Law 181/2018,
 * and the E-Signature / Electronic Transactions framework. Business-to-business service: labs subscribe as businesses.
 * Every factual claim here must stay true of the running system (hosting, backups, payment method, logging).
 * When a claim changes, update the text and bump LEGAL_VERSION / LEGAL_UPDATED_AT.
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

export const LEGAL_VERSION = '2026-12-v4'
export const LEGAL_UPDATED_AT = '2026-12-14'

export const SUPPORT_PHONE = '01024549574'
/** Subscriptions are paid by InstaPay or mobile wallet to this number. */
export const PAYMENT_PHONE = SUPPORT_PHONE
/** International form of SUPPORT_PHONE for tel: and WhatsApp links. */
export const SUPPORT_PHONE_INTL = '+201024549574'

/** Days a deleted record can survive inside rolling backups. Keep in step with the backup script. */
const BACKUP_RETENTION_DAYS = 35

const contactLineAr = `للتواصل: اتصال أو واتساب على ${SUPPORT_PHONE}، أو من صفحة "تواصل معنا".`
const contactLineEn = `Contact: call or WhatsApp ${SUPPORT_PHONE}, or use the "Contact us" page.`

export const LEGAL_DOCS: LegalDoc[] = [
  {
    slug: 'terms',
    title: { ar: 'الشروط والأحكام', en: 'Terms of Service', fr: 'Conditions d’utilisation' },
    summary: {
      ar: 'العقد بين معملك ومنصة دنت تاج: الاشتراك، الدفع، ملكية البيانات، وحدود المسؤولية.',
      en: 'The contract between your lab and Denttag: subscription, payment, data ownership and liability.',
    },
    sections: {
      ar: [
        {
          heading: '1. التعريفات والقبول',
          paragraphs: [
            '«المنصة» أو «نحن» تعني خدمة دنت تاج (Denttag) لإدارة معامل الأسنان المتاحة على denttag.com وتطبيقاتها. «المعمل» أو «أنت» تعني معمل الأسنان المسجَّل وصاحبه ومستخدميه. «بيانات المعمل» تعني كل ما يُدخله المعمل أو يرفعه على المنصة.',
            'بتسجيل معمل أو استخدام المنصة فأنت توافق على هذه الشروط وعلى السياسات المرتبطة بها (الخصوصية، الاسترداد، الاستخدام المقبول، ملفات الارتباط، أمن البيانات)، وتُعد جميعها عقداً واحداً. الموافقة الإلكترونية عند التسجيل لها نفس أثر التوقيع.',
            'المنصة خدمة مقدّمة للمنشآت (معامل الأسنان) لاستخدامها في نشاطها المهني، وليست موجهة للأفراد المستهلكين.',
          ],
        },
        {
          heading: '2. أهلية التسجيل والحساب',
          bullets: [
            'يجب أن يكون من يسجّل المعمل بالغاً سن الرشد (21 سنة) ومخوّلاً بالتعاقد نيابةً عن المعمل.',
            'تلتزم بصحة بيانات التسجيل (اسم المعمل، اسم المسؤول، الموبايل، البريد الإلكتروني) وبتحديثها عند تغيّرها.',
            'يخضع كل معمل جديد لمراجعة المنصة قبل التفعيل، ويحق لنا رفض التسجيل دون إبداء أسباب.',
            'صاحب المعمل مسؤول عن حسابات موظفيه وصلاحياتهم وعن سرية كلمات المرور، وعن كل ما يتم من خلال حسابات معمله. أبلغنا فوراً عند الشك في أي دخول غير مصرح به.',
          ],
        },
        {
          heading: '3. الترخيص',
          paragraphs: [
            'نمنح المعمل ترخيص استخدام شخصي غير حصري وغير قابل للتحويل أو الترخيص من الباطن، طوال مدة اشتراكه المفعّل، لاستخدام المنصة في إدارة أعمال معمله فقط.',
          ],
        },
        {
          heading: '4. الفترة التجريبية والباقات والدفع',
          bullets: [
            'فترة تجريبية مجانية واحدة لكل معمل مدتها 30 يوماً تبدأ من تاريخ الموافقة على المعمل. يُحظر فتح حسابات متكررة للاستفادة منها، ويحق لنا إيقاف الحسابات المكررة.',
            'أسعار الباقات وما تشمله من أشهر مجانية معروضة داخل المنصة وعلى صفحة الأسعار، والسعر المعتمد هو المعروض وقت الدفع. الأسعار بالجنيه المصري.',
            `الدفع بالتحويل عبر إنستا باي (InstaPay) أو إحدى محافظ الموبايل المصرية إلى رقم المنصة ${PAYMENT_PHONE} فقط، ثم إدخال رقم العملية في المنصة. لا نطلب منك أي بيانات كارت أو كلمات سر، ولا نقبل الدفع لأي رقم آخر.`,
            'يُفعَّل الاشتراك بعد تأكدنا من وصول التحويل، عادةً في نفس اليوم خلال مواعيد العمل. إذا لم نجد التحويل نرفض الطلب ونوضح السبب داخل المنصة، ويمكنك إعادة الإرسال.',
            'أنت مسؤول عن صحة رقم العملية والمبلغ، وعن أي رسوم يفرضها البنك أو المحفظة على التحويل.',
            'لا يوجد تجديد تلقائي ولا خصم دون فعل منك. عند انتهاء الاشتراك يُقفل الدخول للنظام حتى التجديد مع بقاء بياناتك محفوظة، ويمكن طلب مهلة واحدة حتى 7 أيام تخضع لموافقة المنصة.',
            'لا يؤثر تغيير الأسعار على باقة مدفوعة بالفعل حتى نهاية مدتها.',
            'الاسترداد والإلغاء تحكمهما "سياسة الاسترداد والإلغاء".',
          ],
        },
        {
          heading: '5. ملكية بيانات المعمل',
          paragraphs: [
            'بيانات المعمل ملك للمعمل وحده، ومعزولة عن بيانات المعامل الأخرى. يمكنك تصديرها في أي وقت بصيغ Excel و PDF خلال مدة الاشتراك ومهلة ما بعد الإلغاء.',
            'المعمل هو «المتحكم» في بيانات المرضى والأطباء التي يُدخلها، والمنصة «معالج» لها نيابةً عنه وبتعليماته فقط، كما هو مفصّل في "سياسة الخصوصية". نمنح المنصة ترخيصاً محدوداً لمعالجة بيانات المعمل بالقدر اللازم فقط لتقديم الخدمة ونسخها احتياطياً وحمايتها.',
          ],
        },
        {
          heading: '6. التزامات المعمل تجاه بيانات المرضى',
          bullets: [
            'يقر المعمل بأن لديه سنداً قانونياً لإدخال بيانات المرضى (مثل موافقة المريض أو تكليف الطبيب المعالج)، وبأن بيانات المرضى القُصّر تُدخل بموافقة وليهم وفق القانون.',
            'ننصح بإدخال أقل قدر لازم من بيانات المريض (الاسم أو كود المريض وتفاصيل الحالة الفنية)، وعدم إدخال الرقم القومي أو أي بيانات لا تحتاجها الحالة.',
            'المعمل مسؤول عن الرد على طلبات المرضى بشأن بياناتهم بصفته المتحكم، ونساعده في ذلك.',
          ],
        },
        {
          heading: '7. الملكية الفكرية',
          paragraphs: [
            'المنصة وبرمجياتها وتصميمها وعلامتها التجارية ومحتواها مملوكة لنا. لا يجوز نسخها أو تعديلها أو إعادة بيعها أو تفكيكها أو محاولة الوصول لكودها المصدري. أي اقتراحات تقدمها لتحسين المنصة يجوز لنا استخدامها دون مقابل.',
          ],
        },
        {
          heading: '8. توفر الخدمة والصيانة',
          bullets: [
            'نبذل عناية الشخص المعتاد لإتاحة الخدمة باستمرار مع نسخ احتياطية يومية، لكن لا نضمن خلوها التام من الأعطال، وقد تتوقف للصيانة مع إخطار مسبق قدر الإمكان.',
            'المنصة أداة إدارية وليست أداة تشخيص أو قرار طبي؛ القرارات الفنية والطبية مسؤولية المعمل والطبيب.',
            'أنت مسؤول عن مراجعة دقة ما تُدخله وما تصدره المنصة من فواتير وتقارير قبل استخدامها.',
          ],
        },
        {
          heading: '9. حدود المسؤولية',
          bullets: [
            'في حدود ما يسمح به القانون، لا نكون مسؤولين عن الأضرار غير المباشرة، مثل الأرباح أو الفرص الفائتة.',
            'في حدود ما يسمح به القانون، لا تتجاوز مسؤوليتنا الإجمالية عن أي مطالبة ما دفعه المعمل لنا خلال الـ 12 شهراً السابقة لها.',
            'لا تسري هذه الحدود في حالات الغش أو الخطأ الجسيم أو أي حالة لا يجوز فيها قانوناً تحديد المسؤولية (المادة 217 من القانون المدني).',
          ],
        },
        {
          heading: '10. الإيقاف والإنهاء',
          bullets: [
            'يجوز لنا إيقاف الحساب مؤقتاً أو إنهاؤه عند مخالفة "سياسة الاستخدام المقبول" أو هذه الشروط، أو بعد انتهاء الاشتراك ومهلته دون تجديد، مع إخطارك داخل المنصة أو على رقمك المسجل كلما أمكن.',
            'يجوز للمعمل إنهاء التعاقد وطلب إغلاق حسابه في أي وقت.',
            'بعد الإغلاق أو انتهاء الاشتراك دون تجديد نحتفظ ببيانات المعمل 60 يوماً لتمكينه من التصدير، ثم نحذفها من قاعدة البيانات نهائياً، وتختفي من النسخ الاحتياطية خلال دورة حفظها.',
          ],
        },
        {
          heading: '11. تعديل الشروط',
          paragraphs: [
            'قد نعدّل هذه الشروط أو الأسعار. نُخطرك بأي تعديل جوهري داخل المنصة قبل سريانه بـ 15 يوماً على الأقل. إذا لم توافق على تعديل جوهري يضر بك، يحق لك إنهاء التعاقد قبل سريانه واسترداد قيمة المدة المتبقية من باقتك المدفوعة بالتناسب. استمرارك في الاستخدام بعد السريان يعني قبولك للتعديل.',
          ],
        },
        {
          heading: '12. القانون الحاكم وتسوية النزاعات',
          paragraphs: [
            'تخضع هذه الشروط لقوانين جمهورية مصر العربية. نسعى أولاً لحل أي خلاف ودياً خلال 30 يوماً من إخطار الطرف الآخر به، فإن تعذر ذلك تختص المحاكم المصرية المختصة بنظر النزاع.',
            'إذا بطل أي بند من هذه الشروط، تبقى باقي البنود سارية.',
            contactLineAr,
          ],
        },
      ],
      en: [
        {
          heading: '1. Definitions and acceptance',
          paragraphs: [
            '"Denttag", "the platform" or "we" means the Denttag dental-lab management service at denttag.com and its apps. "The lab" or "you" means the registered dental laboratory, its owner and its users. "Lab data" means everything the lab enters or uploads.',
            'By registering a lab or using the platform you accept these terms and the linked policies (Privacy, Refund, Acceptable Use, Cookies, Data Security), which together form one contract. Electronic acceptance at sign-up has the same effect as a signature.',
            'The platform is a business service for dental laboratories in their professional activity, not a service for individual consumers.',
          ],
        },
        {
          heading: '2. Eligibility and accounts',
          bullets: [
            'The person registering must be of legal age (21) and authorised to contract on behalf of the lab.',
            'You must give accurate registration details (lab name, contact name, mobile, email) and keep them up to date.',
            'Every new lab is reviewed before activation, and we may decline a registration without giving reasons.',
            "The lab owner is responsible for staff accounts, their permissions, password secrecy, and everything done through the lab's accounts. Tell us at once if you suspect unauthorised access.",
          ],
        },
        {
          heading: '3. Licence',
          paragraphs: [
            "We grant the lab a personal, non-exclusive, non-transferable, non-sublicensable licence, for as long as its subscription is active, to use the platform to run the lab's own business.",
          ],
        },
        {
          heading: '4. Free trial, plans and payment',
          bullets: [
            'One 30-day free trial per lab, starting when the lab is approved. Opening repeat accounts to reuse the trial is prohibited, and we may suspend duplicate accounts.',
            'Plan prices and their free months are shown in the app and on the pricing page; the price shown at payment time applies. Prices are in Egyptian pounds.',
            `Payment is by InstaPay or an Egyptian mobile wallet transfer to the platform number ${PAYMENT_PHONE} only, followed by entering the transaction number in the app. We never ask for card details or passwords, and we accept no payment to any other number.`,
            'The subscription activates once we confirm the transfer arrived, normally the same day during working hours. If we cannot find the transfer we reject the report and show the reason in the app; you can send it again.',
            'You are responsible for the transaction number and amount being correct, and for any fees your bank or wallet charges on the transfer.',
            'There is no auto-renewal and nothing is ever taken without your action. When a subscription ends the workspace locks until renewal while your data stays safe; one grace period of up to 7 days may be requested, subject to approval.',
            'Price changes never affect a plan already paid for, until it ends.',
            'Refunds and cancellation follow the Refund & Cancellation Policy.',
          ],
        },
        {
          heading: '5. Ownership of lab data',
          paragraphs: [
            'Lab data belongs to the lab alone and is isolated from other labs. You can export it at any time as Excel or PDF during the subscription and the post-cancellation period.',
            "The lab is the controller of the patient and doctor data it enters; Denttag processes it on the lab's behalf and on its instructions only, as set out in the Privacy Policy. You give us a limited licence to process lab data only as needed to provide, back up and protect the service.",
          ],
        },
        {
          heading: "6. The lab's duties for patient data",
          bullets: [
            "The lab confirms it has a legal basis to enter patient data (such as the patient's consent or the treating doctor's instruction), and that data about minors is entered with their guardian's consent as the law requires.",
            "We recommend entering the minimum patient data needed (a name or patient code and the technical case details) and not entering national ID numbers or anything the case does not need.",
            'As controller, the lab answers patient requests about their data; we help it do so.',
          ],
        },
        {
          heading: '7. Intellectual property',
          paragraphs: [
            'The platform, its software, design, brand and content are ours. You may not copy, modify, resell or decompile them or try to reach their source code. We may use any suggestions you give us to improve the platform without payment.',
          ],
        },
        {
          heading: '8. Availability and maintenance',
          bullets: [
            'We take reasonable care to keep the service available, with daily backups, but cannot guarantee it is free of faults, and it may pause for maintenance with advance notice where possible.',
            'Denttag is a management tool, not a diagnostic or clinical decision tool; technical and clinical decisions remain with the lab and the doctor.',
            'You are responsible for checking what you enter, and the invoices and reports the platform produces, before relying on them.',
          ],
        },
        {
          heading: '9. Limitation of liability',
          bullets: [
            'To the extent the law allows, we are not liable for indirect losses such as lost profits or opportunities.',
            'To the extent the law allows, our total liability for any claim is capped at what the lab paid us in the 12 months before it.',
            'These limits do not apply to fraud, gross fault, or any case where the law does not allow liability to be limited (Civil Code, article 217).',
          ],
        },
        {
          heading: '10. Suspension and termination',
          bullets: [
            'We may suspend or close an account for breaching the Acceptable Use Policy or these terms, or after a subscription and its grace period end without renewal, telling you in the app or on your registered number where possible.',
            'The lab may end the contract and ask to close its account at any time.',
            'After closure, or expiry without renewal, we keep lab data for 60 days so it can be exported, then delete it permanently from the database; it leaves backups as they rotate.',
          ],
        },
        {
          heading: '11. Changes to these terms',
          paragraphs: [
            'We may change these terms or our prices. We tell you about any material change in the app at least 15 days before it applies. If you do not accept a material change that disadvantages you, you may end the contract before it applies and get a pro-rata refund of the unused part of your paid plan. Using the platform after the change applies means you accept it.',
          ],
        },
        {
          heading: '12. Governing law and disputes',
          paragraphs: [
            'These terms are governed by the laws of the Arab Republic of Egypt. We first try to settle any dispute amicably within 30 days of notice; failing that, the competent Egyptian courts have jurisdiction.',
            'If any clause is held invalid, the rest remain in force.',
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
      ar: 'ما البيانات التي نعالجها ولماذا، وأين تُحفظ، ومن يصل إليها، وحقوقك وفق قانون حماية البيانات الشخصية رقم 151 لسنة 2020.',
      en: "What data we process and why, where it is stored, who can access it, and your rights under Egypt's Personal Data Protection Law No. 151 of 2020.",
    },
    sections: {
      ar: [
        {
          heading: '1. أدوارنا وفق القانون',
          paragraphs: [
            'نلتزم بقانون حماية البيانات الشخصية رقم 151 لسنة 2020 ولائحته التنفيذية.',
            'بالنسبة لبيانات المرضى والأطباء التي يُدخلها المعمل: المعمل هو «المتحكم» والمنصة «المعالج». بالنسبة لبيانات حساب المعمل ومستخدميه ورسائل التواصل ودفعات الاشتراك: نحن «المتحكم».',
          ],
        },
        {
          heading: '2. البيانات التي نعالجها',
          bullets: [
            'بيانات المعمل والمسؤول عنه: الاسم، الموبايل، البريد الإلكتروني، المحافظة والمدينة.',
            'بيانات المستخدمين: الاسم، البريد أو الموبايل، الدور والصلاحيات، وسجل الدخول والعمليات الحساسة.',
            'بيانات يُدخلها المعمل: الأطباء والعيادات، أسماء أو أكواد المرضى، تفاصيل الحالات، وملفات المسح والصور (STL/OBJ/PLY/صور/PDF). بيانات المرضى بيانات صحية «حساسة».',
            'البيانات المالية للمعمل: الفواتير، المدفوعات، المصروفات.',
            'دفعات الاشتراك: الباقة، المبلغ، وسيلة الدفع (إنستا باي أو محفظة)، رقم العملية، والرقم الذي حوّلت منه إن أدخلته. لا نطلب ولا نحفظ أي بيانات كروت أو كلمات سر بنكية.',
            'بيانات تقنية: عنوان IP ونوع المتصفح وأوقات الطلبات، لأغراض الأمان ومنع إساءة الاستخدام.',
            'رسائل "تواصل معنا": الاسم ووسيلة التواصل ونص الرسالة.',
          ],
        },
        {
          heading: '3. لماذا نعالجها (الأساس القانوني)',
          bullets: [
            'تنفيذ عقد الاشتراك وتشغيل الخدمة.',
            'الالتزامات القانونية، مثل الاحتفاظ بالسجلات المالية.',
            'مصلحتنا المشروعة في الأمان ومنع الاحتيال وإصلاح الأعطال.',
            'بيانات المرضى نعالجها فقط بتعليمات المعمل ولتقديم الخدمة له، والمعمل هو المسؤول عن وجود السند القانوني لها.',
            'لا نستخدم بيانات المرضى لأي غرض إعلاني أو تسويقي أو لتدريب أي نماذج، ولا نبيع أي بيانات لأي طرف.',
          ],
        },
        {
          heading: '4. التزاماتنا كمعالج لبيانات المرضى',
          bullets: [
            'نعالجها بتعليمات المعمل فقط ولا نستخدمها لحسابنا.',
            'يلتزم كل من يصل إليها من فريقنا بالسرية، ولا يصل إليها إلا عند الضرورة للدعم أو الأمان.',
            'لا نستعين بمعالج فرعي جديد لها دون إخطار المعامل مسبقاً داخل المنصة.',
            'نساعد المعمل في الرد على طلبات أصحاب البيانات وفي الإخطار بأي خرق.',
            'نحذفها عند انتهاء التعاقد وفق مدد الاحتفاظ أدناه.',
          ],
        },
        {
          heading: '5. أين تُحفظ البيانات ومن يصل إليها',
          bullets: [
            'مستخدمو معملك فقط، كلٌّ حسب صلاحياته، والطبيب يرى حالاته فقط عبر بوابة الأطباء أو الرابط الذي يرسله له المعمل.',
            'فريق المنصة عند الضرورة للدعم الفني أو الأمان أو مراجعة دفعات الاشتراك.',
            'خوادم الاستضافة: خادم افتراضي مؤجَّر من شركة Hostinger في فرنسا (الاتحاد الأوروبي)، تُحفظ عليه قاعدة البيانات والملفات المرفوعة. Hostinger لا تصل لمحتوى البيانات في التشغيل العادي.',
            'Google (Gmail): نحفظ لديها نسخة احتياطية يومية من قاعدة البيانات مشفّرة بكلمة سر لا تملكها Google، وقد نستخدمها لإرسال رسائل النظام مثل استعادة كلمة المرور.',
            'Sentry لتتبع الأعطال، فقط إذا فعّلناها: تستقبل تفاصيل الخطأ التقني ومعرّفات فقط، دون أسماء أو أرقام أو بيانات مرضى.',
            'الجهات الرسمية إذا ألزمنا القانون أو حكم قضائي بذلك.',
          ],
        },
        {
          heading: '6. نقل البيانات خارج مصر',
          paragraphs: [
            'لأن الخادم في فرنسا ونسخ الاحتياط والبريد لدى Google، فبيانات المنصة، ومنها بيانات المرضى، تُحفظ وتُعالج خارج مصر في دول توفر مستوى حماية للبيانات لا يقل عن المستوى المصري (الاتحاد الأوروبي واللائحة العامة لحماية البيانات GDPR). نلتزم بالضوابط والتراخيص التي يقررها مركز حماية البيانات الشخصية للنقل عبر الحدود. بتسجيلك المعمل فأنت تعلم بذلك، وعلى المعمل إبلاغ مرضاه به عند الحاجة.',
          ],
        },
        {
          heading: '7. مدة الاحتفاظ',
          bullets: [
            'بيانات المعمل طوال مدة الاشتراك، ثم 60 يوماً بعد الإغلاق أو الانتهاء للتصدير، ثم تُحذف من قاعدة البيانات نهائياً.',
            `البيانات المحذوفة قد تبقى داخل النسخ الاحتياطية المشفرة حتى ${BACKUP_RETENTION_DAYS} يوماً ثم تُحذف مع دورة النسخ.`,
            'سجلات دفعات الاشتراك والسجلات المالية قد نحتفظ بها المدة التي تفرضها القوانين.',
            'رسائل "تواصل معنا" حتى 12 شهراً ما لم تتحول لعلاقة تعاقدية.',
          ],
        },
        {
          heading: '8. حقوقك',
          paragraphs: [
            'يحق لك وفق القانون: العلم بالبيانات المحفوظة عنك والاطلاع عليها والحصول على نسخة منها، تصحيحها أو تحديثها، طلب محوها، الاعتراض على معالجتها أو تقييدها، والعدول عن موافقتك حيث تكون هي الأساس.',
            'للمرضى: يُرجى التوجه أولاً للمعمل بصفته المتحكم، وسنساعده في تنفيذ طلبك.',
            'نرد على الطلبات خلال المدة التي يحددها القانون، وقد نطلب ما يثبت هويتك. يحق لك تقديم شكوى إلى مركز حماية البيانات الشخصية.',
          ],
        },
        {
          heading: '9. خرق البيانات',
          paragraphs: [
            'إذا حدث خرق يمس بيانات شخصية، نُخطر المعمل المتأثر ومركز حماية البيانات الشخصية خلال 72 ساعة من علمنا به، مع بيان طبيعته وما اتخذناه من إجراءات.',
          ],
        },
        {
          heading: '10. تحديث السياسة والتواصل',
          paragraphs: ['نُخطرك داخل المنصة بأي تغيير جوهري في هذه السياسة قبل سريانه.', contactLineAr],
        },
      ],
      en: [
        {
          heading: '1. Our roles under the law',
          paragraphs: [
            "We comply with Egypt's Personal Data Protection Law No. 151 of 2020 and its executive regulations.",
            'For patient and doctor data a lab enters, the lab is the controller and Denttag the processor. For lab account, user, contact-form and subscription-payment data, we are the controller.',
          ],
        },
        {
          heading: '2. Data we process',
          bullets: [
            'Lab and contact person details: name, mobile, email, governorate and city.',
            'User data: name, email or mobile, role and permissions, and sign-in and sensitive-action history.',
            'Data the lab enters: doctors and clinics, patient names or codes, case details, and scan and image files (STL/OBJ/PLY/images/PDF). Patient data is sensitive health data.',
            "The lab's financial data: invoices, payments, expenses.",
            'Subscription payments: plan, amount, method (InstaPay or wallet), transaction number, and the sending number if you enter it. We never ask for or keep card details or banking passwords.',
            'Technical data: IP address, browser type and request times, for security and abuse prevention.',
            'Contact-form messages: name, contact details and message text.',
          ],
        },
        {
          heading: '3. Why we process it (legal basis)',
          bullets: [
            'Performing the subscription contract and running the service.',
            'Legal obligations, such as keeping financial records.',
            'Our legitimate interest in security, fraud prevention and fixing faults.',
            'Patient data is processed only on the lab\'s instructions to serve the lab; the lab is responsible for having a legal basis for it.',
            'We never use patient data for advertising, marketing or training any model, and we never sell any data.',
          ],
        },
        {
          heading: '4. Our commitments as processor of patient data',
          bullets: [
            "We process it only on the lab's instructions and never for our own purposes.",
            'Everyone on our team who may access it is bound to confidentiality and accesses it only when needed for support or security.',
            'We do not add a new sub-processor for it without telling labs in the app first.',
            'We help the lab answer data-subject requests and report any breach.',
            'We delete it when the contract ends, following the retention periods below.',
          ],
        },
        {
          heading: '5. Where data is stored and who can access it',
          bullets: [
            "Your lab's users only, each within their permissions; a doctor sees only their own cases through the doctor portal or a link the lab sends.",
            'The platform team when needed for support, security or reviewing subscription payments.',
            'Hosting: a virtual server rented from Hostinger in France (EU), which holds the database and uploaded files. Hostinger does not access the content in normal operation.',
            "Google (Gmail): holds a daily database backup encrypted with a password Google does not have, and may be used to send system emails such as password resets.",
            'Sentry for error tracking, only if we enable it: it receives technical error details and ids only, never names, numbers or patient data.',
            'Authorities, where the law or a court order requires it.',
          ],
        },
        {
          heading: '6. Transfers outside Egypt',
          paragraphs: [
            "Because the server is in France and backups and email are with Google, platform data, including patient data, is stored and processed outside Egypt, in jurisdictions whose protection is not lower than Egypt's (the EU and its GDPR). We follow the controls and licences the Personal Data Protection Centre sets for cross-border transfers. By registering your lab you acknowledge this, and the lab should tell its patients where needed.",
          ],
        },
        {
          heading: '7. Retention',
          bullets: [
            'Lab data for the life of the subscription, then 60 days after closure or expiry for export, then permanent deletion from the database.',
            `Deleted data may remain inside encrypted backups for up to ${BACKUP_RETENTION_DAYS} days, then leaves as backups rotate.`,
            'Subscription-payment and financial records may be kept as long as the law requires.',
            'Contact-form messages for up to 12 months unless they lead to a contract.',
          ],
        },
        {
          heading: '8. Your rights',
          paragraphs: [
            'Under the law you may: know what data we hold about you, access it and get a copy, correct or update it, ask for it to be erased, object to or restrict its processing, and withdraw consent where consent is the basis.',
            'Patients: please contact the lab first, as the controller; we will help the lab fulfil your request.',
            'We answer within the period the law sets and may ask you to prove your identity. You may complain to the Personal Data Protection Centre.',
          ],
        },
        {
          heading: '9. Data breaches',
          paragraphs: [
            'If a breach affects personal data, we notify the affected lab and the Personal Data Protection Centre within 72 hours of becoming aware of it, describing its nature and the measures taken.',
          ],
        },
        {
          heading: '10. Updates and contact',
          paragraphs: ['We tell you in the app about any material change to this policy before it applies.', contactLineEn],
        },
      ],
    },
  },
  {
    slug: 'refund',
    title: { ar: 'سياسة الاسترداد والإلغاء', en: 'Refund & Cancellation Policy', fr: 'Politique de remboursement' },
    summary: {
      ar: 'متى يحق لك استرداد قيمة الاشتراك، وكيف تسترده، وكيف تلغي.',
      en: 'When you can get your subscription fee back, how it is returned, and how to cancel.',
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
            'بعد 7 أيام لا تُسترد قيمة المدة المتبقية، ويستمر عمل الحساب حتى نهاية الباقة، إلا في الحالات المذكورة في البندين 5 و 6.',
            'الأشهر المجانية المضافة للباقة والخصومات وأكواد الترويج ليس لها قيمة نقدية ولا تُسترد.',
          ],
        },
        {
          heading: '3. تحويل خاطئ أو مكرر',
          paragraphs: [
            'إذا حوّلت مبلغاً أكبر من المطلوب أو حوّلت مرتين بالخطأ، نرد لك الفرق أو التحويل المكرر بالكامل بعد التأكد منه.',
          ],
        },
        {
          heading: '4. كيفية طلب الاسترداد',
          bullets: [
            `أرسل الطلب من صفحة "تواصل معنا" أو على واتساب ${SUPPORT_PHONE} مع اسم المعمل ورقم عملية التحويل (يظهر في صفحة «الاشتراك والمدفوعات»).`,
            'نراجع الطلب ونرد خلال 3 أيام عمل، ونرد المبلغ بنفس الوسيلة (إنستا باي أو المحفظة) إلى نفس الرقم الذي حوّلت منه خلال 14 يوماً من الموافقة.',
            'نرد المبلغ الذي وصلنا كاملاً دون خصم رسوم من جانبنا.',
            'عند الاسترداد يُلغى الاشتراك المدفوع المرتبط به.',
          ],
        },
        {
          heading: '5. أعطال من جانبنا',
          paragraphs: [
            'إذا تعذّر عليك استخدام الخدمة لفترة طويلة بسبب عطل من جانبنا، نعوضك بأيام إضافية على اشتراكك تعادل مدة التوقف على الأقل، أو نرد قيمة المدة المتبقية بالتناسب إذا طلبت إنهاء التعاقد بسبب ذلك.',
          ],
        },
        {
          heading: '6. تعديل الشروط أو إيقاف الخدمة',
          paragraphs: [
            'إذا أنهيت التعاقد لأنك لم توافق على تعديل جوهري في الشروط، أو إذا أوقفنا الخدمة نهائياً، نرد لك قيمة المدة المتبقية من باقتك المدفوعة بالتناسب. لا ينطبق ذلك على الإيقاف بسبب مخالفة "سياسة الاستخدام المقبول".',
          ],
        },
        {
          heading: '7. الإلغاء',
          paragraphs: [
            'لا يوجد تجديد تلقائي، فلن يُطلب منك أي مبلغ دون أن تحوّل بنفسك. يمكنك ببساطة عدم التجديد، أو طلب إغلاق الحساب. نحتفظ ببياناتك 60 يوماً بعد الإغلاق لتتمكن من تصديرها.',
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
            'After 7 days the remaining period is not refunded and the account keeps working until the plan ends, except in the cases in sections 5 and 6.',
            'Free months included in a plan, discounts and promo codes have no cash value and are not refunded.',
          ],
        },
        {
          heading: '3. Wrong or duplicate transfer',
          paragraphs: ['If you sent more than the price or paid twice by mistake, we return the difference or the duplicate transfer in full once confirmed.'],
        },
        {
          heading: '4. How to request a refund',
          bullets: [
            `Send the request from the "Contact us" page or on WhatsApp ${SUPPORT_PHONE} with your lab name and the transfer number (shown on the Subscription & payments page).`,
            'We review it and reply within 3 working days, and return the money the same way (InstaPay or wallet) to the number you sent it from, within 14 days of approval.',
            'We return the full amount we received, with no fees deducted on our side.',
            'A refund cancels the paid subscription it relates to.',
          ],
        },
        {
          heading: '5. Outages on our side',
          paragraphs: [
            'If you cannot use the service for an extended period because of a fault on our side, we add free days at least equal to the downtime, or refund the unused period pro rata if you choose to end the contract because of it.',
          ],
        },
        {
          heading: '6. Changed terms or service closure',
          paragraphs: [
            'If you end the contract because you do not accept a material change to the terms, or if we shut the service down, we refund the unused part of your paid plan pro rata. This does not apply to suspension for breaching the Acceptable Use Policy.',
          ],
        },
        {
          heading: '7. Cancellation',
          paragraphs: [
            'There is no auto-renewal, so you are never asked to pay unless you transfer yourself. You can simply not renew, or ask to close the account. We keep your data for 60 days after closure so you can export it.',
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
            'رفع ملفات تنفيذية أو برمجيات خبيثة أو ملفات أكبر من الحد المسموح (50 ميجابايت للملف).',
            'مشاركة حساب واحد بين عدة أشخاص؛ أنشئ حساباً لكل موظف بصلاحياته.',
            'إدخال بيانات مرضى دون سند قانوني، أو إدخال بيانات لا تحتاجها الحالة.',
            'إرسال بيانات تحويل غير حقيقية أو أرقام عمليات لا تخصك.',
            'إغراق النظام بطلبات آلية (Scraping أو Bots) أو أي استخدام يضر بأداء الخدمة.',
            'إعادة بيع الخدمة أو تأجيرها لطرف آخر.',
            'استخدام المنصة لإرسال محتوى مسيء أو مخالف للقانون.',
          ],
        },
        {
          heading: '3. الإبلاغ عن ثغرة',
          paragraphs: [`إذا اكتشفت ثغرة أمنية، أبلغنا على واتساب ${SUPPORT_PHONE} أو من صفحة "تواصل معنا"، ولا تستغلها ولا تنشرها قبل إصلاحها. نقدّر الإبلاغ المسؤول.`],
        },
        {
          heading: '4. الإجراءات عند المخالفة',
          paragraphs: ['قد نُنذر الحساب أو نوقفه مؤقتاً أو نهائياً حسب جسامة المخالفة، مع حفظ حق المعمل في تصدير بياناته المشروعة، ودون إخلال بحقنا في المطالبة بالتعويض.'],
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
            'Uploading executables, malware, or files over the limit (50 MB per file).',
            'Sharing one account between several people; create an account for each staff member with their own permissions.',
            'Entering patient data without a legal basis, or data the case does not need.',
            'Reporting fake transfers or transaction numbers that are not yours.',
            'Flooding the system with automated requests (scraping, bots) or any use that degrades the service.',
            'Reselling or renting the service to others.',
            'Using the platform to send abusive or unlawful content.',
          ],
        },
        {
          heading: '3. Reporting a vulnerability',
          paragraphs: [`If you find a security issue, tell us on WhatsApp ${SUPPORT_PHONE} or through the "Contact us" page; do not exploit or publish it before it is fixed. We appreciate responsible disclosure.`],
        },
        {
          heading: '4. What happens on a breach',
          paragraphs: ["We may warn, suspend or close the account depending on the severity, while keeping the lab's right to export its legitimate data, and without prejudice to our right to claim damages."],
        },
      ],
    },
  },
  {
    slug: 'cookies',
    title: { ar: 'سياسة ملفات الارتباط والتخزين المحلي', en: 'Cookies & Local Storage Policy', fr: 'Politique des cookies' },
    summary: {
      ar: 'نستخدم التخزين المحلي في متصفحك لتشغيل النظام فقط، بلا أي تتبع إعلاني.',
      en: "We use your browser's local storage only to run the system, with no ad tracking.",
    },
    sections: {
      ar: [
        {
          heading: '1. ماذا نخزّن في متصفحك',
          bullets: [
            'جلسة الدخول لتبقى مسجلاً دون إعادة إدخال كلمة المرور في كل مرة.',
            'تفضيلاتك مثل اللغة والوضع الليلي وقفل الشاشة المالية والتنبيهات التي أغلقتها.',
            'ملفات التطبيق المخزّنة مؤقتاً (PWA) ليعمل النظام بسرعة ويمكن تثبيته على جهازك.',
          ],
        },
        {
          heading: '2. ما لا نستخدمه',
          paragraphs: ['لا نستخدم ملفات ارتباط إعلانية، ولا أدوات تحليلات أو تتبع من أطراف ثالثة، ولا نبيع أي بيانات تصفح. لذلك لا نعرض لافتة موافقة على ملفات الارتباط: كل ما نخزّنه ضروري لتشغيل الخدمة التي طلبتها.'],
        },
        {
          heading: '3. تتبع الأعطال',
          paragraphs: ['إذا فعّلنا خدمة تتبع الأعطال (Sentry)، فهي ترسل تفاصيل الخطأ التقني مع معرّفات فقط، دون تسجيل للشاشة ودون أسماء أو بيانات مرضى.'],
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
            'Your sign-in session, so you stay signed in without retyping your password.',
            'Your preferences such as language, dark mode, the finance screen lock and alerts you dismissed.',
            'Cached app files (PWA) so the system loads fast and can be installed on your device.',
          ],
        },
        {
          heading: "2. What we don't use",
          paragraphs: ['No advertising cookies, no third-party analytics or trackers, and we never sell browsing data. That is why there is no cookie banner: everything we store is strictly needed for the service you asked for.'],
        },
        {
          heading: '3. Error tracking',
          paragraphs: ['If we enable error tracking (Sentry), it sends technical error details with ids only: no screen recording, no names, no patient data.'],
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
            'جلسات دخول قصيرة العمر (30 دقيقة تتجدد تلقائياً أثناء الاستخدام)، مع إمكانية إنهاء جلسات أي موظف فوراً.',
            'حد لعدد محاولات الدخول لمنع التخمين.',
            'قاعدة البيانات غير متاحة من الإنترنت، والدخول على الخادم مقصور على إدارة المنصة.',
          ],
        },
        {
          heading: '3. الصلاحيات والرقابة',
          bullets: [
            'صلاحيات تفصيلية لكل دور (فني، محاسب، استقبال...) يحددها صاحب المعمل.',
            'سجل رقابة للعمليات الحساسة لا يمكن تعديله أو حذفه من داخل المنصة.',
            'قفل إضافي اختياري للشاشات المالية.',
          ],
        },
        {
          heading: '4. الملفات',
          paragraphs: ['يُفحص نوع كل ملف مرفوع من محتواه الفعلي وليس من امتداده فقط، والحد الأقصى 50 ميجابايت، ولا يُعرض أي ملف إلا بعد التحقق من صلاحية الطالب.'],
        },
        {
          heading: '5. النسخ الاحتياطي',
          paragraphs: [
            `نسخة احتياطية يومية من قاعدة البيانات مشفّرة (AES-256) تُحفظ على الخادم وتُرسل نسخة منها خارج الخادم، ونسخة يومية من الملفات المرفوعة على الخادم. نحتفظ بالنسخ حتى ${BACKUP_RETENTION_DAYS} يوماً.`,
          ],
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
            "Short-lived sessions (30 minutes, renewed automatically while you work), and you can end any staff member's sessions immediately.",
            'Sign-in attempts are rate limited to stop guessing.',
            'The database is not reachable from the internet, and server access is limited to the platform team.',
          ],
        },
        {
          heading: '3. Permissions and audit',
          bullets: [
            'Detailed permissions per role (technician, accountant, reception...) set by the lab owner.',
            'An audit log of sensitive actions that cannot be edited or deleted from inside the platform.',
            'An optional extra lock on finance screens.',
          ],
        },
        {
          heading: '4. Files',
          paragraphs: ["Each upload is checked by its actual content, not just its extension, with a 50 MB limit, and a file is served only after checking the requester's permission."],
        },
        {
          heading: '5. Backups',
          paragraphs: [
            `A daily AES-256 encrypted database backup kept on the server with a copy sent off the server, and a daily backup of uploaded files on the server. Backups are kept for up to ${BACKUP_RETENTION_DAYS} days.`,
          ],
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
