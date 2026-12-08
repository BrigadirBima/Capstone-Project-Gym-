import { CheckCircle2, Info, X, AlertTriangle } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'

const tones = {
  default: { icon: Info, cls: 'text-maroon-900' },
  success: { icon: CheckCircle2, cls: 'text-mint-600' },
  warning: { icon: AlertTriangle, cls: 'text-pink' },
}

export default function Toaster() {
  const { toasts, dismissToast } = useApp()
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-[60] flex flex-col items-center gap-2 px-4">
      {toasts.map((t) => {
        const { icon: Icon, cls } = tones[t.tone] || tones.default
        return (
          <div
            key={t.id}
            role="status"
            className="pointer-events-auto animate-toast-in flex w-full max-w-md items-center gap-3 rounded-2xl border border-maroon-900/10 bg-white px-4 py-3 shadow-[0_20px_50px_-20px_rgba(46,14,34,.45)]"
          >
            <Icon className={`h-5 w-5 shrink-0 ${cls}`} />
            <p className="flex-1 text-sm font-medium text-maroon-900">{t.message}</p>
            <button
              onClick={() => dismissToast(t.id)}
              className="grid h-7 w-7 place-items-center rounded-full text-maroon-900/50 transition hover:bg-maroon-900/5 hover:text-maroon-900"
              aria-label="Tutup notifikasi"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
