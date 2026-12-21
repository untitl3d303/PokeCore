import { createContext, useContext, useEffect, useState } from 'react'
import { tr } from '@shared/lang/tr'
import './menuTabs.css'

// Onglets des 5 menus du jeu (Équipe, Sac, Dresseur, Dex, Carte ; step 566, maquette validée) : bande du lanceur
// posée sur le haut de la fenêtre comme un intercalaire. Fournis par GameView autour des menus ouverts depuis la barre ;
// MenuFrame les dessine (et passe au format 16:9).
export type MenuTabId = 'team' | 'bag' | 'badges' | 'dex' | 'map'
export interface MenuTabsValue {
  tabs: { id: MenuTabId; label: string }[]
  current: MenuTabId
  go: (id: MenuTabId) => void
}
export const MenuTabsContext = createContext<MenuTabsValue | null>(null)
export const useMenuTabs = (): MenuTabsValue | null => useContext(MenuTabsContext)

// Touche « précédent » : la touche à gauche de W / Z, lue par sa place (code KeyQ) : Q en QWERTY, A en AZERTY.
let prevLabel: string | null = null
const loadPrevLabel = async (): Promise<string> => {
  if (prevLabel) return prevLabel
  try {
    const kb = (navigator as Navigator & { keyboard?: { getLayoutMap(): Promise<Map<string, string>> } }).keyboard
    prevLabel = ((await kb?.getLayoutMap())?.get('KeyQ') ?? 'q').toUpperCase()
  } catch {
    prevLabel = 'Q'
  }
  return prevLabel
}

export function MenuTabBand({ value }: { value: MenuTabsValue }) {
  const [prev, setPrev] = useState(prevLabel ?? 'Q')
  useEffect(() => {
    void loadPrevLabel().then(setPrev)
  }, [])
  return (
    <div className="menu-band">
      <span className="kc" title={tr(`${prev} (manette : L) : menu précédent`, `${prev} (pad: L): previous menu`)}>
        {prev}
      </span>
      <i className="sep" />
      {value.tabs.map((t) => (
        <span key={t.id} className="contents">
          <button
            type="button"
            tabIndex={-1}
            aria-pressed={t.id === value.current}
            className="cell"
            onClick={(e) => {
              e.currentTarget.blur()
              if (t.id !== value.current) value.go(t.id)
            }}
          >
            {t.label}
          </button>
          <i className="sep" />
        </span>
      ))}
      <span className="kc" title={tr('E (manette : R) : menu suivant', 'E (pad: R): next menu')}>
        E
      </span>
    </div>
  )
}
