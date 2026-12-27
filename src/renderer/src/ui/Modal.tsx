import { useRef, type ReactNode } from 'react'
import { useMenuNav } from './useMenuNav'
import { tr } from '@shared/lang/tr'

// Fenêtre pop-up du lanceur (ROM, PC général, Mon personnage, En ligne).
// Fermeture : bouton, clic sur le fond sombre, Échap / X. Les alertes (Popup.tsx) restent au-dessus.
// bare : le contenu dessine son propre cadre (PC général).
export default function Modal({ title, onClose, wide, bare, children }: { title: ReactNode; onClose: () => void; wide?: boolean; bare?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useMenuNav(ref, { priority: 5, onBack: onClose })
  if (bare) {
    return (
      <div ref={ref} role="dialog" aria-modal="true" className="fixed inset-0 z-30 bg-black/70">
        {children}
      </div>
    )
  }
  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className={`hud-menu flex max-h-full w-full flex-col gap-3 rounded-2xl border-2 border-slate-700 bg-slate-900 p-4 text-slate-100 shadow-2xl ${wide ? 'max-w-[1700px]' : 'max-w-2xl'}`}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-[var(--accent)]">{title}</h2>
          <button type="button" tabIndex={-1} onClick={onClose} className="hud-btn rounded-xl bg-slate-800 px-3 py-1 text-sm hover:bg-slate-700">
            {tr('Fermer (Échap)', 'Close (Esc)')}
          </button>
        </div>
        <div className="flex min-h-0 flex-col gap-3 overflow-y-auto overflow-x-hidden">{children}</div>
      </div>
    </div>
  )
}
