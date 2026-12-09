import { useRef } from 'react'
import { useMenuNav } from './ui/useMenuNav'

// Fenêtre d'alerte (message simple ou demande de confirmation), au-dessus de tout.
interface Props {
  title: string
  text: string
  confirmLabel?: string
  cancelLabel?: string // absent = simple message avec un seul bouton
  danger?: boolean
  onConfirm: () => void
  onCancel?: () => void
}

export default function Popup({ title, text, confirmLabel = 'OK', cancelLabel, danger, onConfirm, onCancel }: Props) {
  // Au-dessus de tout : flèches gauche/droite entre les boutons, Entrée valide, Échap / X = annuler (ou OK s'il n'y a qu'un bouton).
  const ref = useRef<HTMLDivElement>(null)
  useMenuNav(ref, { priority: 10, onBack: onCancel ?? onConfirm })
  return (
    <div ref={ref} className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6" role="alertdialog" aria-modal="true">
      <div className="flex w-full max-w-md flex-col gap-3 rounded-2xl border-2 border-[var(--accent)] bg-slate-900 p-5 text-slate-100 shadow-2xl">
        <div className={`text-lg font-bold ${danger ? 'text-rose-400' : 'text-[var(--accent)]'}`}>{title}</div>
        <p className="text-sm text-slate-300">{text}</p>
        <div className="flex justify-end gap-2">
          {cancelLabel && (
            <button type="button" onClick={onCancel} className="rounded-xl bg-slate-800 px-4 py-2 text-sm font-semibold hover:bg-slate-700">
              {cancelLabel}
            </button>
          )}
          <button
            type="button"
            autoFocus
            onClick={onConfirm}
            className={`rounded-xl px-4 py-2 text-sm font-semibold ${danger ? 'bg-rose-600 text-white hover:bg-rose-500' : 'bg-[var(--accent)] text-slate-950'}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
