/** Format YYYYMMDD berdasarkan zona waktu lokal. */
export function dayKey(date: Date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}${m}${d}`
}

export function nowISO(date: Date = new Date()): string {
  return date.toISOString()
}

/** Awal hari lokal sebagai ISO (untuk query rentang tanggal). */
export function startOfDayISO(date: Date = new Date()): string {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  return d.toISOString()
}

/** Awal hari berikutnya (batas atas eksklusif). */
export function endOfDayISO(date: Date = new Date()): string {
  const d = new Date(date)
  d.setHours(24, 0, 0, 0)
  return d.toISOString()
}

/** Format tanggal & waktu pendek bahasa Indonesia (mis. 15 Okt 2026, 14.30). */
export function formatDateShort(iso: string): string {
  try {
    const d = new Date(iso)
    return d.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}

