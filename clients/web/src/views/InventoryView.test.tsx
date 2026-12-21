import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { PaymentMethod, StockMovementType } from '../api/enums'
import { mockApi } from '../test/mockApi'
import { renderWithQuery } from '../test/render'
import { InventoryView } from './InventoryView'

const FIRST_LOAD = { timeout: 4000 }

const overview = { totalStockValue: 29000, totalProducts: 1, totalMaterialsPurchasedThisMonth: 29000, totalSupplierPayables: 5000, suppliersCount: 1, lowStockCount: 0 }
const supplier = { id: 'sup-1', name: 'Ivoclar Egypt', phone: '0102', address: null, totalPurchased: 29000, totalPaid: 24000, balanceOwed: 5000 }
const item = {
  id: 'item-1', name: 'Zirconia disc 98mm', category: 'Zirconia', unit: 'disc', quantityOnHand: 4, unitCost: 1450, stockValue: 5800,
  isLowStock: false, supplierName: 'Ivoclar Egypt', shadeOrSpec: 'A2',
}

function setupApi(extra: Record<string, unknown> = {}) {
  return mockApi({
    'GET /api/v1/inventory/overview': overview,
    'GET /api/v1/inventory/suppliers': [supplier],
    'GET /api/v1/inventory/items': { items: [item] },
    'GET /api/v1/inventory/purchases': { items: [] },
    'GET /api/v1/inventory/movements': { items: [] },
    ...extra,
  })
}

const renderInventory = () => renderWithQuery(<InventoryView lang="en" financeLocked={false} />)

async function fillPurchase(user: ReturnType<typeof userEvent.setup>, quantity = '2', price = '1450') {
  await user.type(await screen.findByRole('textbox', { name: 'Product / material name *' }, FIRST_LOAD), 'Zirconia disc 98mm')
  await user.type(screen.getByRole('combobox', { name: 'Company name *' }), 'Ivoclar Egypt')
  const qty = screen.getByRole('spinbutton', { name: 'Quantity *' })
  await user.clear(qty)
  await user.type(qty, quantity)
  await user.type(screen.getByRole('spinbutton', { name: 'Unit price *' }), price)
}

describe('InventoryView purchases', () => {
  it('saves a purchase paid in full for its total', async () => {
    const api = setupApi({ 'POST /api/v1/inventory/purchases': { id: 'pur-1', purchaseNumber: 'PUR-1' } })
    renderInventory()
    const user = userEvent.setup()

    const save = await screen.findByRole('button', { name: 'Save purchase' }, FIRST_LOAD)
    expect(save).toBeDisabled()
    await fillPurchase(user)
    await user.click(save)

    await waitFor(() => expect(api.callsTo('POST', '/api/v1/inventory/purchases')).toHaveLength(1))
    expect(api.callsTo('POST', '/api/v1/inventory/purchases')[0].body).toMatchObject({
      supplierName: 'Ivoclar Egypt',
      paidAmount: 2900,
      paymentMethod: PaymentMethod.Cash,
      lines: [{ productName: 'Zirconia disc 98mm', quantity: 2, unitPrice: 1450 }],
    })
    expect(await screen.findByText(/Purchase PUR-1 recorded/)).toBeInTheDocument()
  })

  it('records a purchase on credit as a debt to the supplier', async () => {
    const api = setupApi({ 'POST /api/v1/inventory/purchases': { id: 'pur-2', purchaseNumber: 'PUR-2' } })
    renderInventory()
    const user = userEvent.setup()

    await fillPurchase(user)
    await user.click(screen.getByRole('button', { name: /^On credit/ }))
    await user.click(screen.getByRole('button', { name: 'Save purchase' }))

    await waitFor(() => expect(api.callsTo('POST', '/api/v1/inventory/purchases')).toHaveLength(1))
    expect(api.callsTo('POST', '/api/v1/inventory/purchases')[0].body).toMatchObject({ paidAmount: 0 })
  })

  it('will not save a purchase with no quantity', async () => {
    setupApi()
    renderInventory()
    const user = userEvent.setup()

    await fillPurchase(user, '0')

    expect(screen.getByRole('button', { name: 'Save purchase' })).toBeDisabled()
  })
})

describe('InventoryView stock', () => {
  it('withdraws stock for lab use, but never more than is on hand', async () => {
    const api = setupApi({ 'POST /api/v1/inventory/movements': {} })
    renderInventory()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: /Warehouse Stock/ }, FIRST_LOAD))

    await user.click(screen.getByRole('button', { name: 'Consume' }))
    const dialog = await screen.findByRole('dialog')
    const qty = within(dialog).getByLabelText(/Quantity/)
    const confirm = within(dialog).getByRole('button', { name: 'Confirm withdrawal' })
    await user.clear(qty)
    await user.type(qty, '5')
    expect(confirm).toBeDisabled()

    await user.clear(qty)
    await user.type(qty, '3')
    await user.click(confirm)

    await waitFor(() => expect(api.callsTo('POST', '/api/v1/inventory/movements')).toHaveLength(1))
    expect(api.callsTo('POST', '/api/v1/inventory/movements')[0].body).toMatchObject({
      inventoryItemId: 'item-1', movementType: StockMovementType.LabConsumptionOut, quantity: 3,
    })
  })

  it('deletes a stock item only after confirming', async () => {
    const api = setupApi({ 'DELETE /api/v1/inventory/items/item-1': {} })
    renderInventory()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: /Warehouse Stock/ }, FIRST_LOAD))

    await user.click(screen.getByRole('button', { name: /Delete item/ }))
    const dialog = await screen.findByRole('dialog')
    expect(api.callsTo('DELETE', '/api/v1/inventory/items/item-1')).toHaveLength(0)
    await user.click(within(dialog).getByRole('button', { name: 'Delete item' }))

    await waitFor(() => expect(api.callsTo('DELETE', '/api/v1/inventory/items/item-1')).toHaveLength(1))
    expect(await screen.findByText('Product removed.')).toBeInTheDocument()
  })
})

describe('InventoryView suppliers', () => {
  it('pays a supplier debt, starting from the full balance', async () => {
    const api = setupApi({ 'POST /api/v1/inventory/supplier-payments': {} })
    renderInventory()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: /Suppliers & Debts/ }, FIRST_LOAD))

    await user.click(screen.getByRole('button', { name: 'Pay Debt' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByLabelText(/Amount/)).toHaveValue(5000)
    await user.click(within(dialog).getByRole('button', { name: 'Confirm payment' }))

    await waitFor(() => expect(api.callsTo('POST', '/api/v1/inventory/supplier-payments')).toHaveLength(1))
    expect(api.callsTo('POST', '/api/v1/inventory/supplier-payments')[0].body).toMatchObject({ supplierId: 'sup-1', amount: 5000 })
  })
})
