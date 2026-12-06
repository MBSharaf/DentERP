import { FileText, ShieldCheck, X } from '@phosphor-icons/react'
import { useState } from 'react'
import type { Lang } from '../i18n/translations'

interface LegalDocsModalProps {
  lang: Lang
  initialTab?: 'terms' | 'privacy'
  onClose: () => void
}

export function LegalDocsModal({ lang, initialTab = 'terms', onClose }: LegalDocsModalProps) {
  const [tab, setTab] = useState<'terms' | 'privacy'>(initialTab)
  const isAr = lang === 'ar'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-5 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bento-card flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-4"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center gap-2.5">
            {tab === 'terms' ? (
              <FileText weight="duotone" size={22} style={{ color: 'var(--brand-teal-ink)' }} />
            ) : (
              <ShieldCheck weight="duotone" size={22} style={{ color: 'var(--brand-teal-ink)' }} />
            )}
            <div>
              <h2 className="text-base font-extrabold">
                {tab === 'terms'
                  ? isAr
                    ? 'شروط وأحكام استخدام منصة Dent ERP'
                    : 'Dent ERP Terms of Service'
                  : isAr
                    ? 'سياسة الخصوصية وحماية بيانات المعامل'
                    : 'Dent ERP Privacy & Data Protection Policy'}
              </h2>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {isAr ? 'الإصدار القانوني: 2026-12-v1 · جمهورية مصر العربية' : 'Version 2026-12-v1 · Arab Republic of Egypt'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-xl p-1" style={{ background: 'var(--bg-subtle)' }}>
              <button
                type="button"
                onClick={() => setTab('terms')}
                className="cursor-pointer rounded-lg px-3 py-1 text-xs font-bold transition"
                style={{
                  background: tab === 'terms' ? 'var(--bg-surface)' : 'transparent',
                  color: tab === 'terms' ? 'var(--text-primary)' : 'var(--text-muted)',
                }}
              >
                {isAr ? 'شروط الاستخدام' : 'Terms'}
              </button>
              <button
                type="button"
                onClick={() => setTab('privacy')}
                className="cursor-pointer rounded-lg px-3 py-1 text-xs font-bold transition"
                style={{
                  background: tab === 'privacy' ? 'var(--bg-surface)' : 'transparent',
                  color: tab === 'privacy' ? 'var(--text-primary)' : 'var(--text-muted)',
                }}
              >
                {isAr ? 'سياسة الخصوصية' : 'Privacy'}
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="btn-surface flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl"
            >
              <X weight="bold" size={15} />
            </button>
          </div>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-5 text-sm leading-7" style={{ color: 'var(--text-secondary)' }}>
          {tab === 'terms' ? (
            isAr ? (
              <>
                <section>
                  <h3 className="mb-1 text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    1. نطاق الخدمة والترخيص
                  </h3>
                  <p>
                    تمنح منصة <strong>Dent ERP</strong> معمل الأسنان المسجل ترخيصاً غير حصري لاستخدام نظام إدارة المعمل السحابي (إدارة
                    الحالات، خطوط الإنتاج، المخزن، الفواتير، المحاسبة، وعمولات الفنيين) وفقاً لباقة الاشتراك المفعلة.
                  </p>
                </section>
                <section>
                  <h3 className="mb-1 text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    2. الفترة التجريبية المجانية والباقات
                  </h3>
                  <ul className="list-disc space-y-1 ps-5">
                    <li>يحق لكل معمل <strong>فترة تجريبية مجانية واحدة فقط لمدة 30 يوماً</strong> برقم موبايل مصري وبريد إلكتروني فريدين؛ ويُحظر فتح حسابات متكررة للتحايل على الفترة المجانية.</li>
                    <li>الباقات الرسمية (خصم 25% + شهور مجانية): <strong>4,700 ج.م لـ 3 شهور + شهر مجاناً</strong>، أو <strong>9,000 ج.م لـ 6 شهور + شهرين مجاناً</strong>، أو <strong>18,750 ج.م لسنة + 3 شهور مجاناً</strong>.</li>
                    <li>المعمل الجديد بيكون <strong>في انتظار موافقة إدارة المنصة</strong> بعد التسجيل، والفترة التجريبية بتبدأ من تاريخ الموافقة.</li>
                    <li>يتم التحقق من إيصالات التحويل (InstaPay / فودافون كاش / تحويل بنكي) وتفعيل الاشتراك خلال <strong>5 إلى 10 دقائق بحد أقصى</strong>.</li>
                    <li>عند انتهاء الاشتراك يتوقف النظام تلقائياً عن التشغيل حتى التجديد، مع إتاحة <strong>طلب مهلة واحدة بحد أقصى 7 أيام</strong> في دورة الاشتراك الخاضعة لموافقة الإدارة.</li>
                  </ul>
                </section>
                <section>
                  <h3 className="mb-1 text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    3. ملكية البيانات وسريتها
                  </h3>
                  <p>
                    جميع بيانات المعمل (قائمة الأطباء، الحالات، ملفات الـ STL والصور، الفواتير، والحسابات) هي <strong>ملك خالص 100% للمعمل</strong>،
                    ومعزولة تماماً عن أي معمل آخر على مستوى قاعدة البيانات (Multi-Tenant Isolation). يحق للمعمل تصدير بياناته في أي وقت بصيغ Excel و PDF.
                  </p>
                </section>
                <section>
                  <h3 className="mb-1 text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    4. الاستخدام المقبول وأمن الحسابات
                  </h3>
                  <p>
                    يلتزم صاحب المعمل بإدارة صلاحيات موظفيه وفنييه والحفاظ على سرية كلمات المرور. الحد الأقصى لأي ملف مرفوع هو <strong>50 ميجابايت</strong>،
                    ويُحظر رفع أي ملفات تنفيذية أو برمجيات خبيثة. تخضع جميع العمليات الحساسة لسجل رقابة غير قابل للتعديل (Audit Log).
                  </p>
                </section>
                <section>
                  <h3 className="mb-1 text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    5. القانون الحاكم والدعم الفني
                  </h3>
                  <p>
                    تخضع هذه الشروط لأحكام القوانين المعمول بها في <strong>جمهورية مصر العربية</strong>، وتتوفر قناة الدعم الفني المباشر داخل النظام
                    لمعالجة أي أعطال أو استفسارات.
                  </p>
                </section>
              </>
            ) : (
              <>
                <section>
                  <h3 className="mb-1 text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    1. Service License & Scope
                  </h3>
                  <p>
                    <strong>Dent ERP</strong> grants each registered dental laboratory a non-exclusive subscription license to operate its cloud workspace
                    (cases, production workflow, inventory, invoicing, accounting, and technician payroll).
                  </p>
                </section>
                <section>
                  <h3 className="mb-1 text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    2. Free Trial, Packages & Verification SLA
                  </h3>
                  <p>
                    Each lab receives one 30-day free trial bound to a unique verified Egyptian mobile number and email. New labs await platform approval and the trial starts on approval.
                    Paid plans (25% off + free months): 4,700 EGP for 3 months + 1 free, 9,000 EGP for 6 months + 2 free, or 18,750 EGP for 12 months + 3 free. Transfer receipts are verified within 5–10 minutes max. Expired workspaces automatically lock
                    until renewed or granted a one-time approved grace period (up to 7 days).
                  </p>
                </section>
                <section>
                  <h3 className="mb-1 text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    3. Data Ownership & Security
                  </h3>
                  <p>
                    All laboratory records, doctor accounts, patient names, 3D STL scans (max 50 MB/file), invoices, and accounting ledgers remain 100%
                    owned by the laboratory and strictly isolated via database-level multi-tenant filters. Governed by the laws of the Arab Republic of Egypt.
                  </p>
                </section>
              </>
            )
          ) : isAr ? (
            <>
              <section>
                <h3 className="mb-1 text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  1. البيانات التي نجمعها
                </h3>
                <p>
                  نجمع فقط البيانات اللازمة لتشغيل معملك: بيانات تسجيل المعمل وصاحب المعمل، بيانات الموظفين والفنيين وصلاحياتهم، بيانات الأطباء
                  والعيادات، تفاصيل حالات التركيبات ومرفقات المسح الرقمي (STL/OBJ/PLY/صور/PDF)، والسجلات المالية والفواتير وإيصالات الاشتراك.
                </p>
              </section>
              <section>
                <h3 className="mb-1 text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  2. العزل التام والتشفير وحماية البيانات الطبية
                </h3>
                <ul className="list-disc space-y-1 ps-5">
                  <li>يتم تشفير كلمات المرور بتشفير <strong>PBKDF2</strong> أحادي الاتجاه ولا يمكن لأي شخص (حتى إدارة المنصة) قراءة كلمة مرورك.</li>
                  <li>يتم نقل جميع البيانات عبر اتصال مشفّر <strong>HTTPS / TLS</strong> وتُحفظ ملفات المعامل في مسارات معزولة ومحمية بتحقق الصلاحيات عند كل تحميل.</li>
                  <li>لا نبيع ولا نشارك بيانات معملك أو أطبائك أو مرضاك مع أي طرف ثالث أو منافس نهائياً.</li>
                </ul>
              </section>
              <section>
                <h3 className="mb-1 text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  3. النسخ الاحتياطي والاحتفاظ بالبيانات
                </h3>
                <p>
                  يتم أخذ نسخ احتياطية مشفرة ومفحوصة يومياً لقاعدة البيانات وملفات المعامل لضمان استمرارية العمل وحماية البيانات من التلف أو الفقد.
                  عند إلغاء الاشتراك نحتفظ ببيانات المعمل لفترة سماح 60 يوماً لتمكين التصدير أو إعادة التفعيل قبل الحذف النهائي الآمن.
                </p>
              </section>
              <section>
                <h3 className="mb-1 text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  4. حقوق صاحب المعمل
                </h3>
                <p>
                  يحق لصاحب المعمل في أي وقت استعراض سجل الرقابة (Audit Log)، إيقاف جلسات أي موظف، تصدير جميع تقاريره وفواتيره، أو طلب إغلاق الحساب
                  ومسح البيانات عبر تذكرة دعم فني رسمية.
                </p>
              </section>
            </>
          ) : (
            <>
              <section>
                <h3 className="mb-1 text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  1. Data We Collect & Strict Non-Sharing Pledge
                </h3>
                <p>
                  We store only data required to run your dental laboratory: lab & staff accounts, doctor clinics, case records, 3D scan files, invoices,
                  accounting ledgers, and subscription receipts. We never sell or share laboratory, clinic, or patient data with third parties.
                </p>
              </section>
              <section>
                <h3 className="mb-1 text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  2. Encryption, Multi-Tenant Isolation & Daily Backups
                </h3>
                <p>
                  Passwords are hashed with PBKDF2, traffic is protected with HTTPS/TLS and strict security headers, files are validated by magic bytes,
                  and automated daily backups protect operational continuity. Labs may export records at any time or request deletion via Support.
                </p>
              </section>
            </>
          )}
        </div>

        <div
          className="flex items-center justify-end border-t px-5 py-3"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="btn-primary cursor-pointer rounded-xl px-5 py-2 text-xs font-bold"
          >
            {isAr ? 'فهمت · إغلاق' : 'Understood · Close'}
          </button>
        </div>
      </div>
    </div>
  )
}
