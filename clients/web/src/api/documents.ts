import { fetchAuthedBlobUrl } from './client'

/** The two printed forms of an invoice: the A4 invoice and the 80mm receipt that lists every case. */
export type InvoicePdfFormat = 'invoice' | 'receipt'

const invoicePdfPath = (invoiceId: string, format: InvoicePdfFormat, lang: string) =>
  `/api/v1/invoices/${invoiceId}/pdf?format=${format}&lang=${lang}`

const caseTicketPath = (caseId: string, lang: string) => `/api/v1/cases/${caseId}/job-ticket.pdf?lang=${lang}`

const caseReceiptPath = (caseId: string, lang: string) => `/api/v1/cases/${caseId}/receipt.pdf?lang=${lang}`

/**
 * Opens a PDF in a new tab, ready to print. The tab is opened before the request so popup blockers
 * treat it as part of the click (callers that must save something first open the tab themselves and
 * pass it in); when the browser blocks it anyway (a call that is not directly
 * from a click), the file is downloaded instead.
 */
async function openPdf(path: string, preopenedTab?: Window | null): Promise<void> {
  const tab = preopenedTab === undefined ? window.open('', '_blank') : preopenedTab
  try {
    const url = await fetchAuthedBlobUrl(path)
    if (!url) throw new Error('Could not load the document')
    if (tab) {
      tab.location.href = url
    } else {
      const a = document.createElement('a')
      a.href = url
      a.download = 'document.pdf'
      a.click()
    }
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch (e) {
    tab?.close()
    throw e
  }
}

export const openInvoicePdf = (invoiceId: string, format: InvoicePdfFormat, lang: string) =>
  openPdf(invoicePdfPath(invoiceId, format, lang))

/** The A6 lab ticket (QR, doctor, patient, teeth, stages) that travels with the case. */
export const openCaseTicket = (caseId: string, lang: string, preopenedTab?: Window | null) =>
  openPdf(caseTicketPath(caseId, lang), preopenedTab)

/** The A6 delivery receipt for the doctor/courier (synced doctor code/clinic/address, Palmer cross, Try-In dates, NO stage checkboxes). */
export const openCaseReceipt = (caseId: string, lang: string, preopenedTab?: Window | null) =>
  openPdf(caseReceiptPath(caseId, lang), preopenedTab)
