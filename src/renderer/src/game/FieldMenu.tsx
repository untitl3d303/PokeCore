// Sur la carte : les menus en colonne sur le bord droit et les 10 raccourcis dans un bandeau en bas au centre.
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { tr } from '@shared/lang/tr'
import MenuIcon, { type MenuIconName } from '../ui/MenuIcon'
import ItemIcon from './ItemIcon'
import { getDialogState, subscribeDialog } from './dialogBus'
import { watchRoom } from './SinnohWatch'
import './fieldMenu.css'

// Agrandissement entier des objets (en pixels d'écran) selon la hauteur de la fenêtre : ils restent nets.
function itemScale(): number {
  const dpr = window.devicePixelRatio || 1
  return Math.max(2, Math.round((window.innerHeight * dpr) / 600)) / dpr
}

/** Mesure refaite quand la fenêtre change de taille. */
function useMeasure(read: () => number): number {
  const [s, set] = useState(read)
  useEffect(() => {
    const on = (): void => set(read())
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [read])
  return s
}

/** Bord droit : panneaux (coop, minimap) en haut, puis les menus jusqu'à la place de la montre ouverte. */
export function FieldRail({ hidden, top, children }: { hidden: boolean; top: ReactNode; children: ReactNode }) {
  const bottom = useMeasure(watchRoom)
  return (
    <div className={`fm-rail ${hidden ? 'hidden' : 'flex'}`} style={{ bottom }}>
      <div className="fm-top">{top}</div>
      {children}
    </div>
  )
}

export interface FieldMenuEntry {
  icon: MenuIconName
  label: string
  open: () => void
}

export function FieldMenu({ entries }: { entries: FieldMenuEntry[] }) {
  const [over, setOver] = useState<MenuIconName | null>(null)
  return (
    <nav className="fm-col">
      {entries.map((e) => (
        <button
          key={e.icon}
          type="button"
          tabIndex={-1}
          aria-label={e.label}
          className="fm-btn"
          onMouseEnter={() => setOver(e.icon)}
          onMouseLeave={() => setOver(null)}
          onClick={(ev) => {
            ev.currentTarget.blur() // les touches restent au héros
            e.open()
          }}
        >
          <MenuIcon name={e.icon} on={over === e.icon} />
          <span className="fm-tip">{e.label}</span>
        </button>
      ))}
    </nav>
  )
}

interface Slot {
  num: number
  name: string
  count: number
}

/** Raccourcis 1 à 0 ; absents tant qu'aucun n'est réglé, et rangés pendant un dialogue (même place que sa boîte). */
export function HotbarBand({ slots, fire, hidden }: { slots: (Slot | null)[]; fire: (i: number) => void; hidden: boolean }) {
  const item = useMeasure(itemScale)
  const talking = useSyncExternalStore(subscribeDialog, getDialogState).open
  if (hidden || talking || !slots.some((s) => s)) return null
  const side = 24 * item
  return (
    <div className="fm-bar" title={tr('Raccourcis : touches 1 à 0 (assigner depuis le Sac)', 'Shortcuts: keys 1 to 0 (assign from the Bag)')}>
      {slots.map((s, i) => (
        <button
          key={i}
          type="button"
          tabIndex={-1}
          disabled={!s || s.count < 1}
          title={s ? `${s.name} ×${s.count}` : tr('Vide', 'Empty')}
          className={`fm-slot ${s ? '' : 'is-empty'}`}
          style={{ width: side + 8, height: side + 8 }}
          onClick={(e) => {
            e.currentTarget.blur()
            fire(i)
          }}
        >
          {s && <ItemIcon n={s.num} size={side} scale={item} />}
          <i>{(i + 1) % 10}</i>
          {s && s.count !== 1 && <b>{s.count}</b>}
        </button>
      ))}
    </div>
  )
}
