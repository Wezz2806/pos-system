import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ToastContext, type ToastKind } from './toastContext'
import { Icon } from './Icon'

interface ToastItem {
  id: number
  message: string
  kind: ToastKind
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const nextId = useRef(1)
  const stackRef = useRef<HTMLDivElement>(null)

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const show = useCallback(
    (message: string, kind: ToastKind = 'success') => {
      const id = nextId.current++
      setItems((prev) => [...prev, { id, message, kind }])
      window.setTimeout(() => {
        dismiss(id)
      }, 3400)
    },
    [dismiss],
  )

  useEffect(() => {
    const el = stackRef.current
    if (!el || typeof el.showPopover !== 'function') return
    try {
      if (items.length > 0) {
        if (el.matches(':popover-open')) {
          // Re-promote above any newly opened modal dialog
          el.hidePopover()
        }
        el.showPopover()
      } else if (el.matches(':popover-open')) {
        el.hidePopover()
      }
    } catch {
      // Fallback to fixed positioning when popover API isn't active
    }
  }, [items])

  const api = useMemo(() => ({ show }), [show])

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        ref={stackRef}
        className="toast-stack"
        aria-live="polite"
        {...({ popover: 'manual' } as Record<string, string>)}
      >
        {items.map((t) => (
          <div key={t.id} className={`toast${t.kind === 'success' ? '' : ` ${t.kind}`}`}>
            <span className="toast-dot" aria-hidden="true" />
            <span className="toast-msg">{t.message}</span>
            <button
              type="button"
              className="toast-close"
              onClick={() => dismiss(t.id)}
              aria-label="Tutup notifikasi"
            >
              <Icon name="close" size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
