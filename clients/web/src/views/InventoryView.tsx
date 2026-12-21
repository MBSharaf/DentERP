import {
  ArrowDown,
  Buildings,
  CurrencyDollar,
  FileXls,
  Minus,
  Package,
  Plus,
  ShoppingCart,
  Trash,
  Warning,
} from '../components/icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState, type ReactNode } from 'react'
import { authedJson, downloadAuthedFile } from '../api/client'
import {
  PAYMENT_METHOD_LABELS,
  PURCHASE_STATUS_META,
  PaymentMethod,
  StockMovementType,
  fmtDate,
  fmtMoney,
} from '../api/enums'
import { PageSkeleton } from '../components/Skeleton'
import { Card } from '../components/ui/Card'
import type { Lang } from '../i18n/translations'
import { Button } from '../components/ui/Button'
import { Field } from '../components/ui/Field'
import { Modal } from '../components/ui/Modal'

type PayMode = 'full' | 'partial' | 'credit'

const PAY_MODES: { key: PayMode; ar: string; en: string }[] = [
  { key: 'full', ar: 'كامل', en: 'In full' },
  { key: 'partial', ar: 'جزء منه', en: 'Part' },
  { key: 'credit', ar: 'آجل', en: 'On credit' },
]

const CATEGORY_PRESETS = ['خامات زيركون', 'إيماكس', 'بورسلين', 'معادن', 'أكريل وريزن', 'جبس ومواد طبع', 'أدوات ومستهلكات']
const UNIT_PRESETS = ['قرص', 'بلوك', 'علبة', 'عبوة', 'قطعة', 'جرام', 'كيلو']

function ChipButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className="cursor-pointer rounded-full border px-3 py-1.5 text-[11px] font-bold transition"
      style={{
        backgroundColor: active ? 'var(--bg-teal-tint)' : 'var(--bg-surface-solid)',
        borderColor: active ? 'var(--brand-teal)' : 'var(--border-hairline)',
        color: active ? 'var(--brand-teal-ink)' : 'var(--ink-secondary)',
      }}
    >
      {children}
    </button>
  )
}

interface InventoryOverviewDto {
  totalProducts: number
  lowStockCount: number
  totalStockValue: number
  totalMaterialsPurchasedThisMonth: number
  totalSupplierPayables: number
  suppliersCount: number
}

interface SupplierDto {
  id: string
  name: string
  phone?: string | null
  address?: string | null
  openingBalance: number
  totalPurchased: number
  totalPaid: number
  balanceOwed: number
  itemsCount: number
}

interface InventoryItemDto {
  id: string
  name: string
  category: string
  unit: string
  supplierName: string
  unitCost: number
  quantityOnHand: number
  stockValue: number
  reorderLevel: number
  isLowStock: boolean
  shadeOrSpec?: string | null
  batchNumber?: string | null
}

interface MaterialPurchaseDto {
  id: string
  purchaseNumber: string
  supplierId: string
  supplierName: string
  purchaseDateUtc: string
  supplierInvoiceRef?: string | null
  totalAmount: number
  paidAmount: number
  balanceDue: number
  paymentMethod: number
  paymentStatus: number
  notes?: string | null
  lines: { id: string; productName: string; unit: string; quantity: number; unitPrice: number; lineTotal: number }[]
}

interface StockMovementDto {
  id: string
  productName: string
  movementType: number
  quantityDelta: number
  unitCost: number
  reference?: string | null
  notes?: string | null
  actorName: string
  createdAtUtc: string
}

export function InventoryView({ lang, financeLocked }: { lang: Lang; financeLocked: boolean }) {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<'purchases' | 'stock' | 'suppliers' | 'movements'>('purchases')
  const formId = useId()
  const [deleteTarget, setDeleteTarget] = useState<InventoryItemDto | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  // Material Purchase Form (Adds product to Warehouse + Posts Expenses 5100 + Supplier Payables 2300!)
  const [supplierName, setSupplierName] = useState('')
  const [supplierPhone, setSupplierPhone] = useState('')
  const [invoiceRef, setInvoiceRef] = useState('')
  const [prodName, setProdName] = useState('')
  const [prodCat, setProdCat] = useState('خامات زيركون')
  const [prodUnit, setProdUnit] = useState('قرص')
  const [prodQty, setProdQty] = useState('1')
  const [prodPrice, setProdPrice] = useState('')
  const [prodSpec, setProdSpec] = useState('')
  const [prodBatch, setProdBatch] = useState('')
  const [paidNow, setPaidNow] = useState('')
  const [payMethod, setPayMethod] = useState<number>(PaymentMethod.Cash)
  const [purNotes, setPurNotes] = useState('')
  const [payMode, setPayMode] = useState<PayMode>('full')

  // Supplier Pay Debt Modal
  const [paySupplierTarget, setPaySupplierTarget] = useState<SupplierDto | null>(null)
  const [supPayAmt, setSupPayAmt] = useState('')
  const [supPayMethod, setSupPayMethod] = useState<number>(PaymentMethod.InstaPay)
  const [supPayRef, setSupPayRef] = useState('')

  // Consume Stock Modal
  const [consumeTarget, setConsumeTarget] = useState<InventoryItemDto | null>(null)
  const [consumeQty, setConsumeQty] = useState('1')
  const [consumeNote, setConsumeNote] = useState('')

  const showToast = (m: string) => {
    setToast(m)
    setTimeout(() => setToast(null), 3500)
  }

  const overviewQuery = useQuery({
    queryKey: ['inventory-overview'],
    queryFn: () => authedJson<InventoryOverviewDto>('/api/v1/inventory/overview'),
  })

  const suppliersQuery = useQuery({
    queryKey: ['inventory-suppliers'],
    queryFn: () => authedJson<SupplierDto[]>('/api/v1/inventory/suppliers'),
  })

  const itemsQuery = useQuery({
    queryKey: ['inventory-items'],
    queryFn: () => authedJson<{ items: InventoryItemDto[] }>('/api/v1/inventory/items?pageSize=100'),
  })

  const purchasesQuery = useQuery({
    queryKey: ['inventory-purchases'],
    queryFn: () => authedJson<{ items: MaterialPurchaseDto[] }>('/api/v1/inventory/purchases?pageSize=50'),
  })

  const movementsQuery = useQuery({
    queryKey: ['inventory-movements'],
    queryFn: () => authedJson<{ items: StockMovementDto[] }>('/api/v1/inventory/movements?pageSize=60'),
    enabled: tab === 'movements',
  })

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['inventory-overview'] })
    void queryClient.invalidateQueries({ queryKey: ['inventory-suppliers'] })
    void queryClient.invalidateQueries({ queryKey: ['inventory-items'] })
    void queryClient.invalidateQueries({ queryKey: ['inventory-purchases'] })
    void queryClient.invalidateQueries({ queryKey: ['inventory-movements'] })
    void queryClient.invalidateQueries({ queryKey: ['accounting-pnl'] })
    void queryClient.invalidateQueries({ queryKey: ['accounting-trial'] })
    void queryClient.invalidateQueries({ queryKey: ['dashboard-executive'] })
  }

  const lineTotal = (Number(prodQty) || 0) * (Number(prodPrice) || 0)
  const paidNum = paidNow.trim() === '' ? lineTotal : Math.min(lineTotal, Math.max(0, Number(paidNow) || 0))
  const remainingDebt = Math.max(0, lineTotal - paidNum)

  const recordPurchaseMutation = useMutation({
    mutationFn: () =>
      authedJson<MaterialPurchaseDto>('/api/v1/inventory/purchases', {
        method: 'POST',
        body: JSON.stringify({
          supplierId: null,
          supplierName: supplierName.trim(),
          supplierPhone: supplierPhone.trim() || null,
          supplierInvoiceRef: invoiceRef.trim() || null,
          paidAmount: paidNum,
          paymentMethod: payMethod,
          notes: purNotes.trim() || null,
          lines: [
            {
              inventoryItemId: null,
              productName: prodName.trim(),
              category: prodCat.trim() || 'خامات معمل',
              unit: prodUnit.trim() || 'قطعة',
              quantity: Number(prodQty),
              unitPrice: Number(prodPrice) || 0,
              shadeOrSpec: prodSpec.trim() || null,
              batchNumber: prodBatch.trim() || null,
            },
          ],
        }),
      }),
    onSuccess: (created) => {
      setProdName('')
      setProdQty('1')
      setProdPrice('')
      setProdSpec('')
      setProdBatch('')
      setPaidNow('')
      setPayMode('full')
      setInvoiceRef('')
      setPurNotes('')
      invalidateAll()
      showToast(
        lang === 'ar'
          ? `تم تسجيل فاتورة شراء ${created.purchaseNumber} وإضافة الكمية للمخزن وترحيل المصروفات والدائن/المدين تلقائياً!`
          : `Purchase ${created.purchaseNumber} recorded, stock updated & double-entry journal posted!`,
      )
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Purchase failed'),
  })

  const paySupplierMutation = useMutation({
    mutationFn: () =>
      authedJson('/api/v1/inventory/supplier-payments', {
        method: 'POST',
        body: JSON.stringify({
          supplierId: paySupplierTarget!.id,
          amount: Number(supPayAmt),
          method: supPayMethod,
          referenceNumber: supPayRef.trim() || null,
        }),
      }),
    onSuccess: () => {
      setPaySupplierTarget(null)
      setSupPayAmt('')
      setSupPayRef('')
      invalidateAll()
      showToast(lang === 'ar' ? 'تم سداد الدفعة للشركة وتحديث رصيد الديون في المحاسبة!' : 'Supplier payment recorded & payables reduced!')
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Payment error'),
  })

  const consumeMutation = useMutation({
    mutationFn: () =>
      authedJson('/api/v1/inventory/movements', {
        method: 'POST',
        body: JSON.stringify({
          inventoryItemId: consumeTarget!.id,
          movementType: StockMovementType.LabConsumptionOut,
          quantity: Number(consumeQty) || 1,
          notes: consumeNote.trim() || 'استخدام داخل المعمل',
        }),
      }),
    onSuccess: () => {
      setConsumeTarget(null)
      setConsumeQty('1')
      setConsumeNote('')
      invalidateAll()
      showToast(lang === 'ar' ? 'تم خصم الكمية المستخدمة من المخزن.' : 'Stock consumption recorded.')
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Stock error'),
  })

  const deleteItemMutation = useMutation({
    mutationFn: (id: string) => authedJson(`/api/v1/inventory/items/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setDeleteTarget(null)
      invalidateAll()
      showToast(lang === 'ar' ? 'تم حذف الصنف من المخزن.' : 'Product removed.')
    },
    onError: (e) => {
      setDeleteTarget(null)
      showToast(e instanceof Error ? e.message : 'Delete failed')
    },
  })

  const ov = overviewQuery.data
  const suppliers = suppliersQuery.data ?? []
  const items = itemsQuery.data?.items ?? []
  const purchases = purchasesQuery.data?.items ?? []

  const fieldCls = 'ui-control w-full'
  const fieldStyle = {}
  const labelCls = 'mb-1.5 block text-[11px] font-semibold'
  const canSavePurchase = Boolean(prodName.trim() && supplierName.trim() && Number(prodQty) > 0 && Number(prodPrice) > 0) && !recordPurchaseMutation.isPending

  const savingLabel = lang === 'ar' ? 'جاري الحفظ...' : 'Saving...'
  const idleSaveLabel = lang === 'ar' ? 'حفظ في المخزن' : 'Save purchase'
  const saveLabel = recordPurchaseMutation.isPending ? savingLabel : idleSaveLabel

  const choosePayMode = (mode: PayMode) => {
    setPayMode(mode)
    // Empty means "paid in full" (see paidNum); "0" records the whole amount as supplier debt.
    if (mode === 'full') setPaidNow('')
    if (mode === 'credit') setPaidNow('0')
    if (mode === 'partial') setPaidNow('')
  }

  if (overviewQuery.isLoading && !ov) {
    return <PageSkeleton />
  }

  return (
    <div className="space-y-4">
      {toast && (
        <div className="rounded-2xl border px-4 py-2.5 text-xs font-semibold" style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)', color: 'var(--brand-teal-ink)' }}>
          {toast}
        </div>
      )}

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card variant="hero" className="p-5">
          <p className="text-xs text-white/70">{lang === 'ar' ? 'قيمة المخزون الحالي' : 'Current Stock Value'}</p>
          <p className={`font-num mt-2 text-2xl font-bold ${financeLocked ? 'finance-blur' : ''}`}>
            {fmtMoney(ov?.totalStockValue ?? 0, lang)}
          </p>
          <p className="mt-1 text-[11px] text-white/60">
            {ov?.totalProducts ?? 0} {lang === 'ar' ? 'منتج/خامة في المخزن' : 'products in stock'}
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'مشتريات الخامات هذا الشهر' : 'Materials Bought (Month)'}</p>
          <p className={`font-num mt-2 text-2xl font-bold ${financeLocked ? 'finance-blur' : ''}`}>
            {fmtMoney(ov?.totalMaterialsPurchasedThisMonth ?? 0, lang)}
          </p>
          <p className="mt-1 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            {lang === 'ar' ? 'مُرحّلة تلقائياً على حساب 5100' : 'Auto-posted to Ledger 5100'}
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'الديون اللي علينا للشركات' : 'Supplier Debts Owed'}</p>
          <p className={`font-num mt-2 text-2xl font-bold ${financeLocked ? 'finance-blur' : ''}`} style={{ color: (ov?.totalSupplierPayables ?? 0) > 0 ? 'var(--accent-coral-ink)' : 'var(--semantic-success)' }}>
            {fmtMoney(ov?.totalSupplierPayables ?? 0, lang)}
          </p>
          <p className="mt-1 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            {ov?.suppliersCount ?? 0} {lang === 'ar' ? 'شركة موردة (حساب 2300)' : 'suppliers (Ledger 2300)'}
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'أصناف قاربت على النفاد' : 'Low Stock Alerts'}</p>
          <p className="font-num mt-2 text-2xl font-bold" style={{ color: (ov?.lowStockCount ?? 0) > 0 ? 'var(--accent-coral-ink)' : 'var(--brand-teal-ink)' }}>
            {ov?.lowStockCount ?? 0}
          </p>
          <p className="mt-1 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            {lang === 'ar' ? 'تحتاج إعادة طلب من المورد' : 'Below reorder threshold'}
          </p>
        </Card>
      </div>

      {/* Sub Navigation + Excel Export */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
        {(
          [
            ['purchases', ShoppingCart, lang === 'ar' ? 'إضافة مشتريات خامات (وفواتير الموردين)' : 'Material Purchases'],
            ['stock', Package, lang === 'ar' ? `جرد المخزن (${items.length})` : `Warehouse Stock (${items.length})`],
            ['suppliers', Buildings, lang === 'ar' ? `الشركات والديون اللي علينا (${suppliers.length})` : `Suppliers & Debts (${suppliers.length})`],
            ['movements', ArrowDown, lang === 'ar' ? 'حركة المخزن (وارد ومنصرف)' : 'Stock Ledger'],
          ] as const
        ).map(([key, Icon, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-bold transition"
            style={{
              background: tab === key ? 'var(--nav-active-bg)' : 'var(--bg-surface-1)',
              color: tab === key ? 'var(--nav-active-fg)' : 'var(--ink-secondary)',
            }}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
        </div>
        <button
          type="button"
          onClick={() => void downloadAuthedFile('/api/v1/inventory/export-excel', `Denttag-Warehouse-${new Date().toISOString().slice(0, 10)}.xlsx`)}
          className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-bold"
          style={{ color: 'var(--semantic-success)' }}
        >
          <FileXls size={16} />
          {lang === 'ar' ? 'تصدير المخزن والمشتريات Excel' : 'Export Warehouse Excel'}
        </button>
      </div>

      {/* Tab 1: Record New Material Purchase + Purchase History */}
      {tab === 'purchases' && (
        <div className="space-y-4">
          <Card className="p-4 sm:p-5">
            <div className="mb-4 flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
                <ShoppingCart size={22} />
              </span>
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold">
                  {lang === 'ar' ? 'تسجيل شراء خامة / منتج جديد للمخزن' : 'Record New Material Purchase'}
                </h3>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
                  {lang === 'ar'
                    ? 'الكمية بتتضاف للمخزن فوراً، والمصروفات وديون الشركة بتتسجل في الحسابات لوحدها.'
                    : 'Stock is added at once; the expense and any supplier debt post to the ledger automatically.'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <div className="space-y-4 lg:col-span-2">
                {/* 1. Product */}
                <fieldset className="space-y-3 rounded-2xl border p-3.5 sm:p-4" style={{ borderColor: 'var(--border-hairline)' }}>
                  <legend className="flex items-center gap-1.5 px-1 text-xs font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                    <Package size={15} />
                    {lang === 'ar' ? 'المنتج' : 'Product'}
                  </legend>
                  <div>
                    <label htmlFor={`${formId}-prodName`} className={labelCls}>{lang === 'ar' ? 'اسم المنتج / الخامة *' : 'Product / material name *'}</label>
                    <input id={`${formId}-prodName`} value={prodName} onChange={(e) => setProdName(e.target.value)} placeholder={lang === 'ar' ? 'مثال: قرص زيركون 98mm A2' : 'e.g. Zirconia disc 98mm A2'} className={fieldCls} style={fieldStyle} />
                  </div>
                  <div>
                    <label className={labelCls}>{lang === 'ar' ? 'التصنيف' : 'Category'}</label>
                    <div className="flex flex-wrap gap-1.5">
                      {CATEGORY_PRESETS.map((c) => (
                        <ChipButton key={c} active={prodCat === c} onClick={() => setProdCat(c)}>{c}</ChipButton>
                      ))}
                    </div>
                    <input value={prodCat} onChange={(e) => setProdCat(e.target.value)} placeholder={lang === 'ar' ? 'أو اكتب تصنيف تاني' : 'Or type another category'} aria-label={lang === 'ar' ? 'التصنيف' : 'Category'} className={`mt-2 ${fieldCls}`} style={fieldStyle} />
                  </div>
                  <div>
                    <label className={labelCls}>{lang === 'ar' ? 'الوحدة' : 'Unit'}</label>
                    <div className="flex flex-wrap gap-1.5">
                      {UNIT_PRESETS.map((u) => (
                        <ChipButton key={u} active={prodUnit === u} onClick={() => setProdUnit(u)}>{u}</ChipButton>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor={`${formId}-spec`} className={labelCls}>{lang === 'ar' ? 'المواصفات / اللون' : 'Shade / spec'}</label>
                      <input id={`${formId}-spec`} value={prodSpec} onChange={(e) => setProdSpec(e.target.value)} placeholder="A2 · 16mm" className={fieldCls} style={fieldStyle} />
                    </div>
                    <div>
                      <label htmlFor={`${formId}-batch`} className={labelCls}>{lang === 'ar' ? 'رقم التشغيلة (اختياري)' : 'Batch # (optional)'}</label>
                      <input id={`${formId}-batch`} value={prodBatch} onChange={(e) => setProdBatch(e.target.value)} dir="ltr" className={fieldCls} style={fieldStyle} />
                    </div>
                  </div>
                </fieldset>

                {/* 2. Supplier */}
                <fieldset className="space-y-3 rounded-2xl border p-3.5 sm:p-4" style={{ borderColor: 'var(--border-hairline)' }}>
                  <legend className="flex items-center gap-1.5 px-1 text-xs font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                    <Buildings size={15} />
                    {lang === 'ar' ? 'الشركة المورّدة' : 'Supplier'}
                  </legend>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="sm:col-span-3">
                      <label htmlFor={`${formId}-supplier`} className={labelCls}>{lang === 'ar' ? 'اسم الشركة *' : 'Company name *'}</label>
                      <input
                        id={`${formId}-supplier`}
                        list="dent-suppliers-list"
                        value={supplierName}
                        onChange={(e) => setSupplierName(e.target.value)}
                        placeholder={lang === 'ar' ? 'اختر شركة مسجلة أو اكتب اسم جديد' : 'Pick a saved supplier or type a new one'}
                        className={fieldCls}
                        style={fieldStyle}
                      />
                      <datalist id="dent-suppliers-list">
                        {suppliers.map((s) => (
                          <option key={s.id} value={s.name} />
                        ))}
                      </datalist>
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor={`${formId}-invoiceRef`} className={labelCls}>{lang === 'ar' ? 'رقم فاتورة الشركة (اختياري)' : 'Supplier invoice # (optional)'}</label>
                      <input id={`${formId}-invoiceRef`} value={invoiceRef} onChange={(e) => setInvoiceRef(e.target.value)} dir="ltr" className={fieldCls} style={fieldStyle} />
                    </div>
                    <div>
                      <label htmlFor={`${formId}-phone`} className={labelCls}>{lang === 'ar' ? 'تليفون الشركة (لو جديدة)' : 'Phone (new supplier)'}</label>
                      <input id={`${formId}-phone`} value={supplierPhone} onChange={(e) => setSupplierPhone(e.target.value)} dir="ltr" placeholder="01xxxxxxxxx" className={fieldCls} style={fieldStyle} />
                    </div>
                  </div>
                </fieldset>

                {/* 3. Quantity, price and payment */}
                <fieldset className="space-y-3 rounded-2xl border p-3.5 sm:p-4" style={{ borderColor: 'var(--border-hairline)' }}>
                  <legend className="flex items-center gap-1.5 px-1 text-xs font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                    <CurrencyDollar size={15} />
                    {lang === 'ar' ? 'الكمية والسعر والدفع' : 'Quantity, price & payment'}
                  </legend>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor={`${formId}-qty`} className={labelCls}>{lang === 'ar' ? 'الكمية *' : 'Quantity *'}</label>
                      <div className="flex items-stretch overflow-hidden rounded-xl border" style={fieldStyle}>
                        <button type="button" aria-label={lang === 'ar' ? 'قلّل الكمية' : 'Decrease quantity'} onClick={() => setProdQty(String(Math.max(1, (Number(prodQty) || 1) - 1)))} className="flex w-10 cursor-pointer items-center justify-center hover:bg-black/5">
                          <Minus size={14} />
                        </button>
                        <input id={`${formId}-qty`} type="number" min={0.1} step="any" value={prodQty} onChange={(e) => setProdQty(e.target.value)} className="font-num w-full min-w-0 bg-transparent px-2 py-2 text-center text-sm font-bold" />
                        <button type="button" aria-label={lang === 'ar' ? 'زوّد الكمية' : 'Increase quantity'} onClick={() => setProdQty(String((Number(prodQty) || 0) + 1))} className="flex w-10 cursor-pointer items-center justify-center hover:bg-black/5">
                          <Plus size={14} />
                        </button>
                      </div>
                    </div>
                    <div>
                      <label htmlFor={`${formId}-price`} className={labelCls}>{lang === 'ar' ? `سعر ال${prodUnit || 'وحدة'} *` : 'Unit price *'}</label>
                      <div className="flex items-center rounded-xl border pe-3" style={fieldStyle}>
                        <input id={`${formId}-price`} type="number" min={0} step="any" value={prodPrice} onChange={(e) => setProdPrice(e.target.value)} placeholder="1450" className="font-num w-full min-w-0 bg-transparent px-3 py-2 text-sm font-bold" />
                        <span className="shrink-0 text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'ج.م' : 'EGP'}</span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className={labelCls}>{lang === 'ar' ? 'دفعت كام؟' : 'How much was paid?'}</label>
                    <div className="grid grid-cols-3 gap-1.5 rounded-xl p-1" style={{ backgroundColor: 'var(--bg-surface-2)' }}>
                      {PAY_MODES.map((m) => (
                        <button
                          key={m.key}
                          type="button"
                          onClick={() => choosePayMode(m.key)}
                          className="cursor-pointer rounded-lg px-2 py-2 text-[11px] font-bold transition"
                          style={{
                            background: payMode === m.key ? 'var(--nav-active-bg)' : 'transparent',
                            color: payMode === m.key ? 'var(--nav-active-fg)' : 'var(--ink-secondary)',
                          }}
                        >
                          {lang === 'ar' ? m.ar : m.en}
                        </button>
                      ))}
                    </div>
                    {payMode === 'partial' && (
                      <div className="mt-2 flex items-center rounded-xl border pe-3" style={fieldStyle}>
                        <input type="number" min={0} max={lineTotal} value={paidNow} onChange={(e) => setPaidNow(e.target.value)} placeholder={lang === 'ar' ? 'المبلغ المدفوع' : 'Amount paid'} aria-label={lang === 'ar' ? 'المبلغ المدفوع' : 'Amount paid'} className="font-num w-full min-w-0 bg-transparent px-3 py-2 text-sm font-bold" />
                        <span className="shrink-0 text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'ج.م' : 'EGP'}</span>
                      </div>
                    )}
                  </div>

                  {payMode !== 'credit' && (
                    <div>
                      <label className={labelCls}>{lang === 'ar' ? 'طريقة الدفع' : 'Payment method'}</label>
                      <div className="flex flex-wrap gap-1.5">
                        {Object.entries(PAYMENT_METHOD_LABELS).map(([k, v]) => (
                          <ChipButton key={k} active={payMethod === Number(k)} onClick={() => setPayMethod(Number(k))}>
                            {lang === 'ar' ? v.ar : v.en}
                          </ChipButton>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <label htmlFor={`${formId}-notes`} className={labelCls}>{lang === 'ar' ? 'ملاحظات (اختياري)' : 'Notes (optional)'}</label>
                    <textarea id={`${formId}-notes`} value={purNotes} onChange={(e) => setPurNotes(e.target.value)} rows={2} className={`${fieldCls} resize-none`} style={fieldStyle} />
                  </div>
                </fieldset>
              </div>

              {/* Summary */}
              <aside className="lg:sticky lg:top-24 lg:self-start">
                <div className="space-y-3 rounded-2xl border p-4" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                  <p className="text-xs font-bold" style={{ color: 'var(--ink-secondary)' }}>{lang === 'ar' ? 'ملخص الفاتورة' : 'Summary'}</p>
                  <div className="rounded-xl p-3" style={{ backgroundColor: 'var(--bg-surface-solid)' }}>
                    <p className="truncate text-sm font-bold">{prodName.trim() || (lang === 'ar' ? 'منتج جديد' : 'New product')}</p>
                    <p className="font-num text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                      {Number(prodQty) || 0} {prodUnit} × {fmtMoney(Number(prodPrice) || 0, lang)}
                    </p>
                  </div>
                  <dl className="space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <dt style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'الإجمالي' : 'Total'}</dt>
                      <dd className="font-num text-base font-bold">{fmtMoney(lineTotal, lang)}</dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'مدفوع الآن' : 'Paid now'}</dt>
                      <dd className="font-num font-bold" style={{ color: 'var(--semantic-success)' }}>{fmtMoney(paidNum, lang)}</dd>
                    </div>
                    <div className="flex items-center justify-between border-t pt-2" style={{ borderColor: 'var(--border-hairline)' }}>
                      <dt style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'دين علينا للشركة' : 'Owed to supplier'}</dt>
                      <dd className="font-num font-bold" style={{ color: remainingDebt > 0 ? 'var(--accent-coral-ink)' : 'var(--semantic-success)' }}>
                        {fmtMoney(remainingDebt, lang)}
                      </dd>
                    </div>
                  </dl>
                  <button
                    type="button"
                    disabled={!canSavePurchase}
                    onClick={() => recordPurchaseMutation.mutate()}
                    className="btn-coral flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl px-5 py-3 text-sm font-bold disabled:opacity-50"
                  >
                    <Plus size={15} />
                    {saveLabel}
                  </button>
                  {!canSavePurchase && !recordPurchaseMutation.isPending && (
                    <p className="text-center text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                      {lang === 'ar' ? 'اكتب اسم المنتج والشركة والسعر عشان تحفظ.' : 'Enter the product, supplier and price to save.'}
                    </p>
                  )}
                </div>
              </aside>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead>
                  <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                    <th className="px-4 py-3 text-start">{lang === 'ar' ? 'رقم الشراء' : 'PO #'}</th>
                    <th className="px-4 py-3 text-start">{lang === 'ar' ? 'الشركة المورّدة' : 'Supplier'}</th>
                    <th className="px-4 py-3 text-start">{lang === 'ar' ? 'الأصناف' : 'Items'}</th>
                    <th className="px-4 py-3 text-start">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
                    <th className="px-4 py-3 text-end">{lang === 'ar' ? 'الإجمالي' : 'Total'}</th>
                    <th className="px-4 py-3 text-end">{lang === 'ar' ? 'المدفوع' : 'Paid'}</th>
                    <th className="px-4 py-3 text-end">{lang === 'ar' ? 'المتبقي علينا' : 'Debt Owed'}</th>
                  </tr>
                </thead>
                <tbody>
                  {purchases.map((p) => {
                    const st = PURCHASE_STATUS_META[p.paymentStatus] ?? PURCHASE_STATUS_META[0]
                    return (
                      <tr key={p.id} className="border-b" style={{ borderColor: 'var(--border-hairline)' }}>
                        <td className="px-4 py-3">
                          <bdi dir="ltr" className="font-mono-code font-bold" style={{ color: 'var(--brand-teal-ink)' }}>{p.purchaseNumber}</bdi>
                          <p className="font-num text-[10px]" style={{ color: 'var(--ink-muted)' }}>{fmtDate(p.purchaseDateUtc)}</p>
                        </td>
                        <td className="px-4 py-3 font-bold">{p.supplierName}</td>
                        <td className="px-4 py-3">
                          {p.lines.map((l) => `${l.productName} (${l.quantity} ${l.unit})`).join(' · ')}
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-full px-2.5 py-0.5 text-[10px] font-bold" style={{ backgroundColor: st.bg, color: st.fg }}>
                            {lang === 'ar' ? st.ar : st.en}
                          </span>
                        </td>
                        <td className={`px-4 py-3 text-end font-num font-bold ${financeLocked ? 'finance-blur' : ''}`}>{fmtMoney(p.totalAmount, lang)}</td>
                        <td className={`px-4 py-3 text-end font-num ${financeLocked ? 'finance-blur' : ''}`} style={{ color: 'var(--semantic-success)' }}>{fmtMoney(p.paidAmount, lang)}</td>
                        <td className={`px-4 py-3 text-end font-num font-bold ${financeLocked ? 'finance-blur' : ''}`} style={{ color: p.balanceDue > 0 ? 'var(--accent-coral-ink)' : 'var(--semantic-success)' }}>{fmtMoney(p.balanceDue, lang)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* Tab 2: Stock Products Table */}
      {tab === 'stock' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                  <th className="px-4 py-3 text-start">{lang === 'ar' ? 'المنتج / الخامة' : 'Product'}</th>
                  <th className="px-4 py-3 text-start">{lang === 'ar' ? 'الشركة المورّدة' : 'Supplier'}</th>
                  <th className="px-4 py-3 text-start">{lang === 'ar' ? 'التصنيف / المواصفات' : 'Category / Spec'}</th>
                  <th className="px-4 py-3 text-end">{lang === 'ar' ? 'الرصيد المتاح' : 'Qty On Hand'}</th>
                  <th className="px-4 py-3 text-end">{lang === 'ar' ? 'سعر الوحدة' : 'Unit Cost'}</th>
                  <th className="px-4 py-3 text-end">{lang === 'ar' ? 'القيمة' : 'Value'}</th>
                  <th className="px-4 py-3 text-end">{lang === 'ar' ? 'إجراء' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className="border-b" style={{ borderColor: 'var(--border-hairline)' }}>
                    <td className="px-4 py-3 font-bold">
                      {item.name}
                      {item.isLowStock && (
                        <span className="ms-2 inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px]" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
                          <Warning size={11} /> {lang === 'ar' ? 'قارب على النفاد' : 'Low'}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">{item.supplierName || '—'}</td>
                    <td className="px-4 py-3">
                      {item.category} {item.shadeOrSpec ? `· ${item.shadeOrSpec}` : ''}
                    </td>
                    <td className="px-4 py-3 text-end font-num font-bold">
                      {item.quantityOnHand} {item.unit}
                    </td>
                    <td className={`px-4 py-3 text-end font-num ${financeLocked ? 'finance-blur' : ''}`}>{fmtMoney(item.unitCost, lang)}</td>
                    <td className={`px-4 py-3 text-end font-num font-bold ${financeLocked ? 'finance-blur' : ''}`}>{fmtMoney(item.stockValue, lang)}</td>
                    <td className="px-4 py-3 text-end">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConsumeTarget(item)}
                          className="btn-surface cursor-pointer rounded-lg px-2.5 py-1 text-[10px] font-bold"
                          style={{ color: 'var(--brand-teal-ink)' }}
                        >
                          {lang === 'ar' ? 'سحب للاستخدام' : 'Consume'}
                        </button>
                        <button aria-label="حذف الصنف · Delete item"
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          className="btn-surface flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg"
                          style={{ color: 'var(--accent-coral-ink)' }}
                        >
                          <Trash size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Tab 3: Suppliers & Debts Owed */}
      {tab === 'suppliers' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                  <th className="px-4 py-3 text-start">{lang === 'ar' ? 'الشركة المورّدة' : 'Supplier Company'}</th>
                  <th className="px-4 py-3 text-start">{lang === 'ar' ? 'الهاتف / العنوان' : 'Contact'}</th>
                  <th className="px-4 py-3 text-end">{lang === 'ar' ? 'إجمالي المشتريات' : 'Purchased'}</th>
                  <th className="px-4 py-3 text-end">{lang === 'ar' ? 'إجمالي المدفوع' : 'Paid'}</th>
                  <th className="px-4 py-3 text-end">{lang === 'ar' ? 'الديون المتبقية علينا' : 'Debt Owed'}</th>
                  <th className="px-4 py-3 text-end">{lang === 'ar' ? 'سداد' : 'Pay'}</th>
                </tr>
              </thead>
              <tbody>
                {suppliers.map((s) => (
                  <tr key={s.id} className="border-b" style={{ borderColor: 'var(--border-hairline)' }}>
                    <td className="px-4 py-3 font-bold">{s.name}</td>
                    <td className="px-4 py-3" style={{ color: 'var(--ink-muted)' }}>{s.phone || '—'} {s.address ? `· ${s.address}` : ''}</td>
                    <td className={`px-4 py-3 text-end font-num ${financeLocked ? 'finance-blur' : ''}`}>{fmtMoney(s.totalPurchased, lang)}</td>
                    <td className={`px-4 py-3 text-end font-num ${financeLocked ? 'finance-blur' : ''}`} style={{ color: 'var(--semantic-success)' }}>{fmtMoney(s.totalPaid, lang)}</td>
                    <td className={`px-4 py-3 text-end font-num font-bold ${financeLocked ? 'finance-blur' : ''}`} style={{ color: s.balanceOwed > 0 ? 'var(--accent-coral-ink)' : 'var(--semantic-success)' }}>
                      {fmtMoney(s.balanceOwed, lang)}
                    </td>
                    <td className="px-4 py-3 text-end">
                      {s.balanceOwed > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setPaySupplierTarget(s)
                            setSupPayAmt(String(s.balanceOwed))
                          }}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1.5 text-[10px] font-bold text-white"
                          style={{ backgroundColor: 'var(--brand-teal-solid)' }}
                        >
                          <CurrencyDollar size={12} />
                          {lang === 'ar' ? 'سداد دفعة' : 'Pay Debt'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Tab 4: Stock Movements Ledger */}
      {tab === 'movements' && (
        <Card className="overflow-hidden">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                <th className="px-4 py-2.5 text-start">{lang === 'ar' ? 'التاريخ' : 'Date'}</th>
                <th className="px-4 py-2.5 text-start">{lang === 'ar' ? 'المنتج' : 'Product'}</th>
                <th className="px-4 py-2.5 text-start">{lang === 'ar' ? 'النوع' : 'Type'}</th>
                <th className="px-4 py-2.5 text-end">{lang === 'ar' ? 'الكمية' : 'Delta'}</th>
                <th className="px-4 py-2.5 text-start">{lang === 'ar' ? 'بواسطة / ملاحظات' : 'Actor / Notes'}</th>
              </tr>
            </thead>
            <tbody>
              {(movementsQuery.data?.items ?? []).map((m) => (
                <tr key={m.id} className="border-b" style={{ borderColor: 'var(--border-hairline)' }}>
                  <td className="px-4 py-2.5 font-num">{fmtDate(m.createdAtUtc)}</td>
                  <td className="px-4 py-2.5 font-bold">{m.productName}</td>
                  <td className="px-4 py-2.5">
                    {m.movementType === StockMovementType.PurchaseIn
                      ? lang === 'ar' ? 'وارد شراء' : 'Purchase In'
                      : lang === 'ar' ? 'منصرف للاستخدام' : 'Lab Used Out'}
                  </td>
                  <td className="px-4 py-2.5 text-end font-num font-bold" style={{ color: m.quantityDelta >= 0 ? 'var(--semantic-success)' : 'var(--accent-coral-ink)' }}>
                    <bdi dir="ltr">{m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}</bdi>
                  </td>
                  <td className="px-4 py-2.5">{m.actorName} {m.notes ? `— ${m.notes}` : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Modal
        open={paySupplierTarget !== null}
        onClose={() => setPaySupplierTarget(null)}
        dismissible={!paySupplierMutation.isPending}
        size="sm"
        title={lang === 'ar' ? `سداد للمورد — ${paySupplierTarget?.name ?? ''}` : `Pay supplier — ${paySupplierTarget?.name ?? ''}`}
        footer={
          <>
            <Button onClick={() => setPaySupplierTarget(null)} disabled={paySupplierMutation.isPending}>
              {lang === 'ar' ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button variant="primary" loading={paySupplierMutation.isPending} disabled={!Number(supPayAmt)} onClick={() => paySupplierMutation.mutate()}>
              {lang === 'ar' ? 'تأكيد السداد' : 'Confirm payment'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={lang === 'ar' ? 'المبلغ (ج.م)' : 'Amount (EGP)'} required>
            <input type="number" min={1} value={supPayAmt} onChange={(e) => setSupPayAmt(e.target.value)} className="ui-control font-num" />
          </Field>
          <Field label={lang === 'ar' ? 'طريقة الدفع' : 'Payment method'}>
            <select value={supPayMethod} onChange={(e) => setSupPayMethod(Number(e.target.value))} className="ui-control">
              {Object.entries(PAYMENT_METHOD_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {lang === 'ar' ? v.ar : v.en}
                </option>
              ))}
            </select>
          </Field>
          <Field label={lang === 'ar' ? 'مرجع التحويل' : 'Reference #'} hint={lang === 'ar' ? 'اختياري' : 'Optional'}>
            <input value={supPayRef} onChange={(e) => setSupPayRef(e.target.value)} className="ui-control" />
          </Field>
        </div>
      </Modal>

      <Modal
        open={consumeTarget !== null}
        onClose={() => setConsumeTarget(null)}
        dismissible={!consumeMutation.isPending}
        size="sm"
        title={lang === 'ar' ? `سحب من المخزن — ${consumeTarget?.name ?? ''}` : `Use stock — ${consumeTarget?.name ?? ''}`}
        description={
          consumeTarget
            ? lang === 'ar'
              ? `المتاح: ${consumeTarget.quantityOnHand}`
              : `On hand: ${consumeTarget.quantityOnHand}`
            : undefined
        }
        footer={
          <>
            <Button onClick={() => setConsumeTarget(null)} disabled={consumeMutation.isPending}>
              {lang === 'ar' ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button variant="primary" loading={consumeMutation.isPending} disabled={!Number(consumeQty) || Number(consumeQty) > (consumeTarget?.quantityOnHand ?? 0)} onClick={() => consumeMutation.mutate()}>
              {lang === 'ar' ? 'تأكيد الخصم من المخزن' : 'Confirm withdrawal'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={lang === 'ar' ? 'الكمية' : 'Quantity'} required>
            <input type="number" min={0.1} max={consumeTarget?.quantityOnHand} step="any" value={consumeQty} onChange={(e) => setConsumeQty(e.target.value)} className="ui-control font-num" />
          </Field>
          <Field label={lang === 'ar' ? 'ملاحظة' : 'Note'} hint={lang === 'ar' ? 'مثال: تفريز حالات النهارده' : "e.g. today's milling"}>
            <input value={consumeNote} onChange={(e) => setConsumeNote(e.target.value)} className="ui-control" />
          </Field>
        </div>
      </Modal>

      <Modal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        dismissible={!deleteItemMutation.isPending}
        size="sm"
        title={lang === 'ar' ? `حذف الصنف — ${deleteTarget?.name ?? ''}` : `Delete item — ${deleteTarget?.name ?? ''}`}
        footer={
          <>
            <Button onClick={() => setDeleteTarget(null)} disabled={deleteItemMutation.isPending}>
              {lang === 'ar' ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button variant="danger" loading={deleteItemMutation.isPending} onClick={() => deleteTarget && deleteItemMutation.mutate(deleteTarget.id)}>
              {lang === 'ar' ? 'حذف الصنف' : 'Delete item'}
            </Button>
          </>
        }
      >
        <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
          {lang === 'ar'
            ? `الرصيد الحالي: ${deleteTarget?.quantityOnHand ?? 0} ${deleteTarget?.unit ?? ''}. الحذف مش بيترجع.`
            : `On hand: ${deleteTarget?.quantityOnHand ?? 0} ${deleteTarget?.unit ?? ''}. This cannot be undone.`}
        </p>
      </Modal>
    </div>
  )
}
