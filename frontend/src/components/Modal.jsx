import { useEffect } from 'react'
import { X } from 'lucide-react'

export default function Modal({ open, onClose, title, children, footer }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && onClose?.()
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4">
      <div className="absolute inset-0 bg-maroon-950/60 backdrop-blur-sm animate-fade-up" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="animate-pop-in relative w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-[0_40px_80px_-30px_rgba(30,8,20,.6)]"
      >
        <div className="flex items-start justify-between gap-4 border-b border-maroon-900/10 px-6 py-5">
          <h3 className="text-lg font-bold text-maroon-900">{title}</h3>
          <button
            onClick={onClose}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-maroon-900/50 transition hover:bg-maroon-900/5 hover:text-maroon-900"
            aria-label="Tutup"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="px-6 py-5">{children}</div>
        {footer && <div className="border-t border-maroon-900/10 bg-blush px-6 py-4">{footer}</div>}
      </div>
    </div>
  )
}
