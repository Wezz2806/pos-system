import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { PosDB } from '../db/db'
import { saveProduct } from './products'
import { saveExpense } from './finances'
import { createWriteOff, voidWriteOff, WriteOffError } from './writeOffs'
import { getProfitLossReport } from './reports'
import { emptyProductForm, emptyUnit } from '../domain/productForm'

let db: PosDB
let n = 0

beforeEach(() => {
  db = new PosDB(`writeoff-test-${n++}`)
})

async function makeProduct(stock = 20) {
  return saveProduct(db, {
    ...emptyProductForm(),
    name: 'Susu Kotak',
    costPrice: 4000,
    stock,
    units: [{ ...emptyUnit(true), name: 'pcs', conversion: 1, isBase: true, priceRetail: 5000 }],
  })
}

describe('createWriteOff', () => {
  it('mengurangi stok, mencatat kerugian HPP, dan tidak menyentuh kas', async () => {
    const id = await makeProduct(20)
    const ledgerBefore = await db.cashLedger.count()

    const wo = await createWriteOff(db, {
      reason: 'expired',
      items: [{ productId: id, qtyBase: 3 }],
    })

    expect(wo.docNo).toMatch(/^RTR-\d{8}-0001$/)
    expect(wo.totalLoss).toBe(12000)
    expect((await db.products.get(id))!.stock).toBe(17)
    expect(await db.cashLedger.count()).toBe(ledgerBefore)

    const mv = await db.stockMovements.where('type').equals('write_off').toArray()
    expect(mv).toHaveLength(1)
    expect(mv[0].qtyBase).toBe(-3)
    expect(mv[0].stockAfter).toBe(17)
  })

  it('menolak jumlah melebihi stok atau kosong', async () => {
    const id = await makeProduct(2)
    await expect(
      createWriteOff(db, { reason: 'expired', items: [{ productId: id, qtyBase: 5 }] }),
    ).rejects.toBeInstanceOf(WriteOffError)
    await expect(createWriteOff(db, { reason: 'expired', items: [] })).rejects.toBeInstanceOf(
      WriteOffError,
    )
    await expect(
      createWriteOff(db, { reason: 'expired', items: [{ productId: id, qtyBase: 0 }] }),
    ).rejects.toBeInstanceOf(WriteOffError)
    expect((await db.products.get(id))!.stock).toBe(2)
  })

  it('void mengembalikan stok dan menghapus kerugian dari laporan', async () => {
    const id = await makeProduct(10)
    const wo = await createWriteOff(db, { reason: 'damaged', items: [{ productId: id, qtyBase: 4 }] })
    expect((await getProfitLossReport(db)).writeOffLoss).toBe(16000)

    await voidWriteOff(db, wo.id!)
    expect((await db.products.get(id))!.stock).toBe(10)
    expect((await getProfitLossReport(db)).writeOffLoss).toBe(0)
    await expect(voidWriteOff(db, wo.id!)).rejects.toBeInstanceOf(WriteOffError)
  })

  it('kerugian mengurangi laba bersih tanpa mengubah laba kotor', async () => {
    const id = await makeProduct(10)
    await saveExpense(db, { category: 'Plastik', amount: 1000 })
    await createWriteOff(db, { reason: 'expired', items: [{ productId: id, qtyBase: 2 }] })

    const pl = await getProfitLossReport(db)
    expect(pl.grossProfit).toBe(0)
    expect(pl.expenses).toBe(1000)
    expect(pl.writeOffLoss).toBe(8000)
    expect(pl.netProfit).toBe(-9000)
  })
})
