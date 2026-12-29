// La 3D d'Ultra-Soleil dans le {#Dex} du jeu : le modèle animé (générations 6 et 7) et la fiche « Voir en 3D ».
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { DexAssets7, DexEntry7, DexIcons7 } from '@shared/n3ds/dex'
import { tr } from '@shared/lang/tr'
import DexFiche from '../game3d/dex/DexFiche'
import DexViewer from '../game3d/dex/DexViewer'
import { useMenuNav } from '../ui/useMenuNav'

let list: Promise<DexEntry7[] | null> | null = null
const entriesOf = (): Promise<DexEntry7[] | null> =>
  (list ??= window.api.dex7.list().then((r) => (r.ok ? r.data : ((list = null), null))))

/** le modèle de l'espèce, animé, à la place de l'image ; `fallback` tant qu'il n'est pas là (ou en cas d'échec) */
export function Dex3DStage({ species, fallback }: { species: number; fallback: React.ReactNode }): React.JSX.Element {
  const [assets, setAssets] = useState<{ species: number; data: DexAssets7 } | null>(null)
  useEffect(() => {
    let alive = true
    void entriesOf().then(async (entries) => {
      const entry = entries?.find((e) => e.species === species && e.form === 0 && !e.female)
      const r = entry && (await window.api.dex7.model(entry.index, false))
      if (alive && r && r.ok) setAssets({ species, data: r.data })
    })
    return () => {
      alive = false
    }
  }, [species])
  if (assets?.species !== species) return <>{fallback}</>
  return (
    <div className="flex h-full w-full flex-col" data-dex-model={species}>
      <DexViewer assets={assets.data} quality="enhanced" />
    </div>
  )
}

/** la fiche complète en 3D, par-dessus le {#Dex} du jeu ; on ne passe qu'aux espèces déjà vues */
export function Dex3DOverlay({ species, seen, onClose }: { species: number; seen: Set<number>; onClose: () => void }): React.JSX.Element {
  const root = useRef<HTMLDivElement>(null)
  const [entries, setEntries] = useState<DexEntry7[] | null>(null)
  const [icons, setIcons] = useState<DexIcons7 | null>(null)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(species)
  useEffect(() => {
    void Promise.all([entriesOf(), window.api.dex7.icons()]).then(([e, i]) => {
      if (e && i.ok) {
        setEntries(e)
        setIcons(i.data)
      } else setError(i.ok ? tr('Fiche illisible.', 'Entry unreadable.') : i.error)
    })
  }, [])
  useMenuNav(root, { priority: 9, onBack: onClose })
  const name = entries?.find((e) => e.species === open)?.name ?? ''
  return createPortal(
    <div ref={root} role="dialog" aria-modal="true" data-dex3d-fiche={open} className="hud-bg fixed inset-0 z-[60] flex flex-col gap-3 bg-slate-950 p-4 text-slate-100">
      <div className="flex items-center gap-3">
        <span className="text-sm text-slate-400">N° {String(open).padStart(3, '0')}</span>
        <strong className="text-xl">{name}</strong>
        <button type="button" tabIndex={-1} onClick={onClose} className="hud-btn ml-auto rounded-xl bg-slate-800 px-3 py-1 text-sm hover:bg-slate-700">
          {tr('Retour', 'Back')}
        </button>
      </div>
      {entries && icons ? (
        <DexFiche key={open} species={open} entries={entries} icons={icons} onOpen={(s) => seen.has(s) && setOpen(s)} />
      ) : (
        <div className="p-4 text-sm text-slate-400">{error || tr('Lecture de la ROM…', 'Reading the ROM…')}</div>
      )}
    </div>,
    document.body
  )
}
