import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { authedJson } from '../../../api/client'
import { InvoiceMode, InvoiceStatus } from '../../../api/enums'
import type { Lang } from '../../../i18n/translations'
import { createDefaultPeriodFilter, resolvePeriodBounds, type PeriodFilterValue } from '../../../lib/periodFilter'
import type { DoctorCaseDto, DoctorDetailDto, DoctorInvoiceDto, DoctorStatementDto, DoctorTab } from '../types'

/** A doctor's cases and invoices fit one page; older ones are reached by narrowing the period. */
const DOCTOR_PAGE_SIZE = '100'
const NO_CASES: DoctorCaseDto[] = []
const NO_INVOICES: DoctorInvoiceDto[] = []

function periodParams(doctorId: string, bounds: { fromIso?: string | null; toIso?: string | null }) {
  const params = new URLSearchParams({ doctorId, pageSize: DOCTOR_PAGE_SIZE })
  if (bounds.fromIso) params.set('fromDate', bounds.fromIso)
  if (bounds.toIso) params.set('toDate', bounds.toIso)
  return params.toString()
}

/** Everything shown for the selected doctor: profile, cases, invoices and (when opened) the statement. */
export function useDoctorWorkspace(doctorId: string | null, activeTab: DoctorTab, lang: Lang) {
  const [casesPeriod, setCasesPeriod] = useState<PeriodFilterValue>(createDefaultPeriodFilter)
  const [invoicesPeriod, setInvoicesPeriod] = useState<PeriodFilterValue>(createDefaultPeriodFilter)
  const casesBounds = useMemo(() => resolvePeriodBounds(casesPeriod, lang), [casesPeriod, lang])
  const invoicesBounds = useMemo(() => resolvePeriodBounds(invoicesPeriod, lang), [invoicesPeriod, lang])
  const enabled = Boolean(doctorId)
  const id = doctorId ?? ''

  const detailQuery = useQuery({
    queryKey: ['doctor-detail', doctorId],
    queryFn: () => authedJson<DoctorDetailDto>(`/api/v1/doctors/${id}`),
    enabled,
  })

  const casesQuery = useQuery({
    queryKey: ['doctor-cases', doctorId, casesBounds.fromIso, casesBounds.toIso],
    queryFn: () => authedJson<{ items: DoctorCaseDto[] }>(`/api/v1/cases?${periodParams(id, casesBounds)}`),
    enabled,
  })

  // Issued invoices stay listed so any of them can be downloaded again.
  const invoicesQuery = useQuery({
    queryKey: ['doctor-invoices', doctorId, invoicesBounds.fromIso, invoicesBounds.toIso],
    queryFn: () => authedJson<{ items: DoctorInvoiceDto[] }>(`/api/v1/invoices?${periodParams(id, invoicesBounds)}`),
    enabled,
  })

  const statementQuery = useQuery({
    queryKey: ['doctor-statement', doctorId],
    queryFn: () => authedJson<DoctorStatementDto>(`/api/v1/doctors/${id}/statement`),
    enabled: enabled && activeTab === 'statement',
  })

  const cases = casesQuery.data?.items ?? NO_CASES
  const invoices = invoicesQuery.data?.items ?? NO_INVOICES
  const consolidatedInvoices = invoices.filter((inv) => inv.invoiceMode === InvoiceMode.Consolidated && inv.status !== InvoiceStatus.Voided)

  return {
    detail: detailQuery.data,
    isDetailLoading: detailQuery.isLoading,
    cases,
    isCasesLoading: casesQuery.isLoading,
    uninvoicedCases: cases.filter((c) => !c.invoiceId),
    invoices,
    isInvoicesLoading: invoicesQuery.isLoading,
    consolidatedInvoices,
    statement: statementQuery.data,
    isStatementLoading: statementQuery.isLoading,
    casesPeriod,
    setCasesPeriod,
    casesBounds,
    invoicesPeriod,
    setInvoicesPeriod,
  }
}
