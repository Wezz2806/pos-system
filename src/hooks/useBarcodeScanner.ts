import { useEffect, useRef } from 'react'
import { normalizeBarcode } from '../domain/barcode'

interface UseBarcodeScannerOptions {
  onScan: (code: string) => void
  /** Maksimal jeda antar karakter dalam milidetik (scanner USB biasanya < 30ms) */
  maxIntervalMs?: number
  /** Minimal panjang karakter barcode untuk validasi */
  minLength?: number
  disabled?: boolean
}

export function useBarcodeScanner({
  onScan,
  maxIntervalMs = 80,
  minLength = 3,
  disabled = false,
}: UseBarcodeScannerOptions) {
  const bufferRef = useRef<string>('')
  const lastTimeRef = useRef<number>(0)

  useEffect(() => {
    if (disabled) return

    const handleKeyDown = (e: KeyboardEvent) => {
      // Abaikan tombol modifier
      if (e.ctrlKey || e.altKey || e.metaKey) return

      // Jika kursor sedang fokus di input khusus barcode, biarkan input tersebut yang menangani langsung
      const target = e.target as HTMLElement | null
      if (target?.closest?.('[data-barcode-input="true"]')) {
        bufferRef.current = ''
        return
      }

      const now = Date.now()
      const diff = now - lastTimeRef.current
      lastTimeRef.current = now

      // Jika jeda terlalu lama, reset buffer (ketikan manual manusia)
      if (diff > maxIntervalMs) {
        bufferRef.current = ''
      }

      if (e.key === 'Enter' || e.key === 'Tab') {
        const raw = bufferRef.current
        bufferRef.current = ''
        const code = normalizeBarcode(raw)
        if (code && code.length >= minLength) {
          // Cegah default form submit / pindah fokus bila hasil dari scanner
          e.preventDefault()
          e.stopPropagation()
          onScan(code)
        }
        return
      }

      // Hanya tangkap karakter tunggal yang printable
      if (e.key.length === 1) {
        bufferRef.current += e.key
      }
    }

    window.addEventListener('keydown', handleKeyDown, true)
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true)
    }
  }, [onScan, maxIntervalMs, minLength, disabled])
}
