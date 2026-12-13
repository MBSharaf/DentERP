import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { authedJson } from '../../api/client'
import { fmtMoney, pickLang } from '../../api/enums'
import type { Lang } from '../../i18n/translations'
import { Plus } from '../icons'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Field } from '../ui/Field'
import { Modal } from '../ui/Modal'

/** Matches the server's AssetFunding enum. */
const AssetFunding = { Cash: 0, Wallets: 1, Bank: 2, OnCredit: 3, OwnedBefore: 4 } as const

const FUNDING_LABELS: Record<number, readonly [string, string, string]> = {
  [AssetFunding.Cash]: ['اتدفع من الخزنة', 'Paid from the cash drawer', 'Payé en espèces'],
  [AssetFunding.Wallets]: ['اتدفع من إنستا باي/المحافظ', 'Paid from InstaPay / wallets', 'Payé par portefeuille'],
  [AssetFunding.Bank]: ['اتدفع من البنك', 'Paid from the bank', 'Payé par banque'],
  [AssetFunding.OnCredit]: ['بالآجل من مورد', 'On credit from a supplier', 'À crédit'],
  [AssetFunding.OwnedBefore]: ['كان عندنا قبل دنت تاج', 'Owned before Denttag', 'Possédé avant Denttag'],
}

/** Matches the server's TreasuryAccount enum. */
const TREASURY: readonly (readonly [number, string, string, string])[] = [
  [0, 'الخزنة', 'Cash drawer', 'Caisse'],
  [1, 'إنستا باي والمحافظ', 'InstaPay & wallets', 'Portefeuilles'],
  [2, 'البنك', 'Bank', 'Banque'],
]

interface FixedAsset {
  id: string
  name: string
  category?: string | null
  purchaseDate: string
  cost: number
  salvageValue: number
  usefulLifeMonths: number
  monthlyDepreciation: number
  accumulatedDepreciation: number
  bookValue: number
  depreciatedThrough: string
  isFullyDepreciated: boolean
  isDisposed: boolean
  disposedOn?: string | null
  disposalProceeds?: number | null
}

const inputCls = 'h-10 w-full rounded-xl border px-3 text-sm'
const inputStyle = { borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }
const MONTHS_PER_YEAR = 12
const cairoToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' })

function useInvalidateBooks() {
  const queryClient = useQueryClient()
  return () => {
    for (const key of ['fixed-assets', 'accounting-trial', 'accounting-pnl', 'balance-sheet', 'journals', 'ledger', 'treasury', 'treasury-movements'])
      void queryClient.invalidateQueries({ queryKey: [key] })
  }
}

/** The lab's equipment with book values, monthly depreciation and disposal. */
export function FixedAssetsPanel({ lang, blur, onToast }: { lang: Lang; blur?: boolean; onToast: (m: string) => void }) {
  const invalidate = useInvalidateBooks()
  const [showDisposed, setShowDisposed] = useState(false)
  const [adding, setAdding] = useState(false)
  const [disposing, setDisposing] = useState<FixedAsset | null>(null)
  const query = useQuery({
    queryKey: ['fixed-assets', showDisposed],
    queryFn: () => authedJson<{ items: FixedAsset[] }>(`/api/v1/fixed-assets?pageSize=100&includeDisposed=${showDisposed}`),
  })
  const run = useMutation({
    mutationFn: () =>
      authedJson<{ months: { monthEnd: string; amount: number }[]; total: number }>('/api/v1/fixed-assets/depreciation', {
        method: 'POST',
        body: JSON.stringify({ throughDate: cairoToday() }),
      }),
    onSuccess: (res) => {
      invalidate()
      onToast(
        res.months.length === 0
          ? pickLang(lang, 'الإهلاك متسجل لحد الشهر ده خلاص.', 'Depreciation is already up to date.', 'Amortissement déjà à jour.')
          : pickLang(
              lang,
              `اتسجل إهلاك ${res.months.length} شهر بإجمالي ${fmtMoney(res.total, lang)}.`,
              `Posted ${res.months.length} month(s) of depreciation, ${fmtMoney(res.total, lang)} in total.`,
              `${res.months.length} mois amortis, ${fmtMoney(res.total, lang)}.`,
            ),
      )
    },
  })
  const items = query.data?.items ?? []
  const money = `text-end font-num ${blur ? 'finance-blur' : ''}`

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b p-4" style={{ borderColor: 'var(--border-hairline)' }}>
        <div className="me-auto">
          <h3 className="font-display text-sm font-bold">{pickLang(lang, 'الأصول الثابتة', 'Fixed assets', 'Immobilisations')}</h3>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
            {pickLang(
              lang,
              'الأجهزة والمعدات وقيمتها بعد الإهلاك. سجّل الإهلاك آخر كل شهر.',
              'Equipment and its value after depreciation. Post depreciation at each month end.',
              'Équipements et valeur nette. Amortissez chaque fin de mois.',
            )}
          </p>
        </div>
        <label className="flex items-center gap-1.5 text-xs">
          <input type="checkbox" checked={showDisposed} onChange={(e) => setShowDisposed(e.target.checked)} />
          {pickLang(lang, 'اعرض المباع', 'Show disposed', 'Afficher cédés')}
        </label>
        <Button size="sm" loading={run.isPending} onClick={() => run.mutate()}>
          {pickLang(lang, 'سجّل إهلاك لحد الشهر ده', 'Post depreciation to this month', 'Amortir jusqu’à ce mois')}
        </Button>
        <Button size="sm" variant="primary" icon={Plus} onClick={() => setAdding(true)}>
          {pickLang(lang, 'أصل جديد', 'New asset', 'Nouvel actif')}
        </Button>
      </div>
      {query.data && items.length === 0 && (
        <p className="px-4 py-6 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
          {pickLang(lang, 'لسه مفيش أصول. ضيف الماكينات والأفران والأجهزة اللي عندك.', 'No assets yet. Add your machines, furnaces and scanners.', 'Aucun actif.')}
        </p>
      )}
      {items.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                <th className="px-4 py-2.5 text-start">{pickLang(lang, 'الأصل', 'Asset', 'Actif')}</th>
                <th className="px-4 py-2.5 text-start">{pickLang(lang, 'الشراء', 'Bought', 'Achat')}</th>
                <th className="px-4 py-2.5 text-end">{pickLang(lang, 'التكلفة', 'Cost', 'Coût')}</th>
                <th className="px-4 py-2.5 text-end">{pickLang(lang, 'إهلاك الشهر', 'Per month', 'Par mois')}</th>
                <th className="px-4 py-2.5 text-end">{pickLang(lang, 'مجمع الإهلاك', 'Depreciated', 'Amorti')}</th>
                <th className="px-4 py-2.5 text-end">{pickLang(lang, 'القيمة الحالية', 'Book value', 'Valeur nette')}</th>
                <th className="px-4 py-2.5" aria-label={pickLang(lang, 'إجراء', 'Action', 'Action')} />
              </tr>
            </thead>
            <tbody>
              {items.map((a) => (
                <tr key={a.id} className="border-b" style={{ borderColor: 'var(--border-hairline)', opacity: a.isDisposed ? 0.6 : 1 }}>
                  <td className="px-4 py-2.5">
                    <span className="font-semibold">{a.name}</span>
                    {a.category && <span style={{ color: 'var(--ink-muted)' }}> · {a.category}</span>}
                    <span className="block text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                      {pickLang(lang, `عمر ${a.usefulLifeMonths} شهر · متسجل لحد ${a.depreciatedThrough}`, `${a.usefulLifeMonths}-month life · through ${a.depreciatedThrough}`, `${a.usefulLifeMonths} mois · jusqu’au ${a.depreciatedThrough}`)}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 font-num whitespace-nowrap">{a.purchaseDate}</td>
                  <td className={`px-4 py-2.5 ${money}`}>{fmtMoney(a.cost, lang)}</td>
                  <td className={`px-4 py-2.5 ${money}`}>{fmtMoney(a.monthlyDepreciation, lang)}</td>
                  <td className={`px-4 py-2.5 ${money}`}>{fmtMoney(a.accumulatedDepreciation, lang)}</td>
                  <td className={`px-4 py-2.5 font-bold ${money}`}>{fmtMoney(a.bookValue, lang)}</td>
                  <td className="px-4 py-2.5 text-end">
                    {a.isDisposed ? (
                      <Badge>{pickLang(lang, `اتباع ${a.disposedOn ?? ''}`, `Disposed ${a.disposedOn ?? ''}`, `Cédé ${a.disposedOn ?? ''}`)}</Badge>
                    ) : (
                      <>
                        {a.isFullyDepreciated && <Badge tone="info" className="me-2">{pickLang(lang, 'اتهلك بالكامل', 'Fully depreciated', 'Totalement amorti')}</Badge>}
                        <Button size="sm" variant="ghost" onClick={() => setDisposing(a)}>
                          {pickLang(lang, 'بيع / تخريد', 'Sell / scrap', 'Céder')}
                        </Button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {adding && (
        <NewAssetDialog
          lang={lang}
          onClose={() => setAdding(false)}
          onDone={() => {
            setAdding(false)
            invalidate()
            onToast(pickLang(lang, 'الأصل اتسجل.', 'Asset added.', 'Actif ajouté.'))
          }}
        />
      )}
      {disposing && (
        <DisposeDialog
          lang={lang}
          asset={disposing}
          onClose={() => setDisposing(null)}
          onDone={() => {
            setDisposing(null)
            invalidate()
            onToast(pickLang(lang, 'الأصل اتشال من الدفاتر.', 'Asset disposed of.', 'Actif cédé.'))
          }}
        />
      )}
    </Card>
  )
}

function NewAssetDialog({ lang, onClose, onDone }: { lang: Lang; onClose: () => void; onDone: () => void }) {
  const [today] = useState(cairoToday)
  const [name, setName] = useState('')
  const [category, setCategory] = useState('')
  const [purchaseDate, setPurchaseDate] = useState(today)
  const [cost, setCost] = useState('')
  const [salvage, setSalvage] = useState('')
  const [lifeYears, setLifeYears] = useState('5')
  const [funding, setFunding] = useState<number>(AssetFunding.Bank)
  const [openingAccumulated, setOpeningAccumulated] = useState('')
  const ownedBefore = funding === AssetFunding.OwnedBefore
  const months = Math.round(Number(lifeYears) * MONTHS_PER_YEAR)
  const monthly = months > 0 ? (Number(cost) - (Number(salvage) || 0)) / months : 0
  const mutation = useMutation({
    mutationFn: () =>
      authedJson('/api/v1/fixed-assets', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          category: category.trim() || null,
          purchaseDate,
          cost: Number(cost),
          salvageValue: Number(salvage) || 0,
          usefulLifeMonths: months,
          funding,
          openingAccumulatedDepreciation: ownedBefore ? Number(openingAccumulated) || 0 : 0,
        }),
      }),
    onSuccess: onDone,
    // The dialog shows the error itself; this keeps the global toast from repeating it.
    onError: () => {},
  })
  return (
    <Modal
      open
      size="md"
      onClose={onClose}
      dismissible={!mutation.isPending}
      title={pickLang(lang, 'أصل ثابت جديد', 'New fixed asset', 'Nouvelle immobilisation')}
      description={pickLang(lang, 'ماكينة، فرن، سكانر، كمبيوتر… أي حاجة بتخدم المعمل أكتر من سنة.', 'A machine, furnace, scanner or computer: anything that serves the lab for more than a year.', 'Tout bien utilisé plus d’un an.')}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            {monthly > 0 && pickLang(lang, `إهلاك شهري تقريباً ${fmtMoney(monthly, lang)}`, `About ${fmtMoney(monthly, lang)} a month`, `Environ ${fmtMoney(monthly, lang)} / mois`)}
          </p>
          <div className="flex gap-2">
            <Button onClick={onClose} disabled={mutation.isPending}>
              {pickLang(lang, 'إلغاء', 'Cancel', 'Annuler')}
            </Button>
            <Button variant="primary" disabled={!name.trim() || !(Number(cost) > 0) || months < 1} loading={mutation.isPending} onClick={() => mutation.mutate()}>
              {pickLang(lang, 'سجّل الأصل', 'Add asset', 'Ajouter')}
            </Button>
          </div>
        </div>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={pickLang(lang, 'الاسم', 'Name', 'Nom')} required>
          <input value={name} maxLength={160} onChange={(e) => setName(e.target.value)} placeholder={pickLang(lang, 'مثلاً: ماكينة تفريز 5 محاور', 'e.g. 5-axis milling machine', 'ex. fraiseuse 5 axes')} className={inputCls} style={inputStyle} />
        </Field>
        <Field label={pickLang(lang, 'التصنيف', 'Category', 'Catégorie')} hint={pickLang(lang, 'اختياري', 'Optional', 'Facultatif')}>
          <input value={category} maxLength={80} onChange={(e) => setCategory(e.target.value)} className={inputCls} style={inputStyle} />
        </Field>
        <Field label={pickLang(lang, 'تاريخ الشراء', 'Purchase date', 'Date d’achat')}>
          <input type="date" value={purchaseDate} max={today} onChange={(e) => setPurchaseDate(e.target.value)} className={inputCls} style={inputStyle} />
        </Field>
        <Field label={pickLang(lang, 'اتدفع إزاي', 'Paid how', 'Financement')}>
          <select value={funding} onChange={(e) => setFunding(Number(e.target.value))} className={inputCls} style={inputStyle}>
            {Object.values(AssetFunding).map((f) => (
              <option key={f} value={f}>
                {pickLang(lang, FUNDING_LABELS[f][0], FUNDING_LABELS[f][1], FUNDING_LABELS[f][2])}
              </option>
            ))}
          </select>
        </Field>
        <Field label={pickLang(lang, 'التكلفة (ج.م)', 'Cost (EGP)', 'Coût (EGP)')} required>
          <input inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} className={`${inputCls} font-num`} style={inputStyle} />
        </Field>
        <Field label={pickLang(lang, 'العمر الإنتاجي (سنين)', 'Useful life (years)', 'Durée (ans)')} required>
          <input inputMode="decimal" value={lifeYears} onChange={(e) => setLifeYears(e.target.value)} className={`${inputCls} font-num`} style={inputStyle} />
        </Field>
        <Field label={pickLang(lang, 'قيمة الخردة في الآخر', 'Salvage value', 'Valeur résiduelle')} hint={pickLang(lang, 'اختياري، اللي هتبيعه بيه في الآخر', 'Optional: what it sells for at the end', 'Facultatif')}>
          <input inputMode="decimal" value={salvage} onChange={(e) => setSalvage(e.target.value)} className={`${inputCls} font-num`} style={inputStyle} />
        </Field>
        {ownedBefore && (
          <Field label={pickLang(lang, 'اتهلك منه قد إيه لحد النهارده', 'Depreciation taken so far', 'Amortissement déjà pris')} hint={pickLang(lang, 'القيمة اللي نزلتها قبل دنت تاج', 'Value lost before Denttag', 'Avant Denttag')}>
            <input inputMode="decimal" value={openingAccumulated} onChange={(e) => setOpeningAccumulated(e.target.value)} className={`${inputCls} font-num`} style={inputStyle} />
          </Field>
        )}
      </div>
      {mutation.error instanceof Error && (
        <p className="mt-3 text-xs font-semibold" role="alert" style={{ color: 'var(--semantic-danger)' }}>
          {mutation.error.message}
        </p>
      )}
    </Modal>
  )
}

function DisposeDialog({ lang, asset, onClose, onDone }: { lang: Lang; asset: FixedAsset; onClose: () => void; onDone: () => void }) {
  const [today] = useState(cairoToday)
  const [date, setDate] = useState(today)
  const [proceeds, setProceeds] = useState('')
  const [into, setInto] = useState(0)
  const mutation = useMutation({
    mutationFn: () =>
      authedJson(`/api/v1/fixed-assets/${asset.id}/dispose`, {
        method: 'POST',
        body: JSON.stringify({ date, proceeds: Number(proceeds) || 0, receivedInto: into }),
      }),
    onSuccess: onDone,
    // The dialog shows the error itself; this keeps the global toast from repeating it.
    onError: () => {},
  })
  return (
    <Modal
      open
      size="sm"
      onClose={onClose}
      dismissible={!mutation.isPending}
      title={pickLang(lang, `بيع أو تخريد ${asset.name}`, `Sell or scrap ${asset.name}`, `Céder ${asset.name}`)}
      description={pickLang(
        lang,
        `القيمة الحالية ${fmtMoney(asset.bookValue, lang)}. الفرق بينها وبين سعر البيع بيتسجل مكسب أو خسارة. سيبه صفر لو اتخرّد.`,
        `Book value ${fmtMoney(asset.bookValue, lang)}. The difference from the sale price is a gain or loss. Leave it at zero to scrap.`,
        `Valeur nette ${fmtMoney(asset.bookValue, lang)}.`,
      )}
      footer={
        <div className="flex justify-end gap-2">
          <Button onClick={onClose} disabled={mutation.isPending}>
            {pickLang(lang, 'رجوع', 'Back', 'Retour')}
          </Button>
          <Button variant="danger" loading={mutation.isPending} onClick={() => mutation.mutate()}>
            {pickLang(lang, 'شيله من الدفاتر', 'Dispose of it', 'Céder')}
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        <Field label={pickLang(lang, 'التاريخ', 'Date', 'Date')}>
          <input type="date" value={date} max={today} min={asset.purchaseDate} onChange={(e) => setDate(e.target.value)} className={inputCls} style={inputStyle} />
        </Field>
        <Field label={pickLang(lang, 'سعر البيع (ج.م)', 'Sale price (EGP)', 'Prix de vente')}>
          <input inputMode="decimal" value={proceeds} onChange={(e) => setProceeds(e.target.value)} placeholder="0" className={`${inputCls} font-num`} style={inputStyle} />
        </Field>
        {Number(proceeds) > 0 && (
          <Field label={pickLang(lang, 'الفلوس دخلت فين', 'Received into', 'Encaissé sur')}>
            <select value={into} onChange={(e) => setInto(Number(e.target.value))} className={inputCls} style={inputStyle}>
              {TREASURY.map(([id, ar, en, fr]) => (
                <option key={id} value={id}>
                  {pickLang(lang, ar, en, fr)}
                </option>
              ))}
            </select>
          </Field>
        )}
        {mutation.error instanceof Error && (
          <p className="text-xs font-semibold" role="alert" style={{ color: 'var(--semantic-danger)' }}>
            {mutation.error.message}
          </p>
        )}
      </div>
    </Modal>
  )
}
