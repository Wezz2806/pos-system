import type { PosDB } from './db'
import { dayKey } from '../domain/date'

/**
 * Nomor dokumen berurutan per hari, mis. "INV-20261015-0001".
 * Aman dipanggil di dalam transaksi Dexie lain (selama tabel counters ikut di scope).
 */
export async function nextDocNumber(
  db: PosDB,
  prefix: string,
  date: Date = new Date(),
): Promise<string> {
  const key = `${prefix}-${dayKey(date)}`
  return db.transaction('rw', db.counters, async () => {
    const current = await db.counters.get(key)
    const value = (current?.value ?? 0) + 1
    await db.counters.put({ key, value })
    return `${key}-${String(value).padStart(4, '0')}`
  })
}
