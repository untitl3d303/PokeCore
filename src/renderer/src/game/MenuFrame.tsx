import { useRef, type ReactNode } from 'react'
import { BAND_H, useMenuSize } from './menuSize'
import { MenuTabBand, MenuTabsContext, useMenuTabs } from './menuTabs'

interface Props {
  children: ReactNode
  z?: 20 | 30 | 40 // couche d'affichage (au-dessus de la carte, du combat...)
  backdrop?: string // classe de la couche sombre derrière le carré
  className?: string // classes du contenu (disposition interne)
  fit?: boolean // hauteur ajustée au contenu (pas de zone vide en bas), au plus 94 % de la hauteur
  wide?: boolean // rectangle 16:9 au lieu du carré (Dex), au plus 76 % de la largeur et 66 % de la hauteur
}

// Cadre commun des menus : un carré centré, de côté = 94 % du plus petit côté de la fenêtre de jeu,
// sur un fond assombri. cqmin = « container query min » : le parent est le conteneur de mesure.
// Ouvert depuis la barre du jeu (onglets fournis par GameView) : format 16:9 et onglets en intercalaire au-dessus.
export default function MenuFrame({ children, z = 20, backdrop = 'bg-black/70', className = '', fit = false, wide = false }: Props) {
  const tabs = useMenuTabs()
  const back = useRef<HTMLDivElement>(null)
  const size = useMenuSize(back)
  // avec onglets, même fond assombri pour les 5 menus (pas de saut de luminosité en changeant)
  const box = `hud-menu flex flex-col gap-3 overflow-y-auto overflow-x-hidden rounded-2xl border border-slate-700 bg-slate-900 p-4 text-slate-100 shadow-2xl ${className}`
  return (
    <div
      ref={back}
      className={`absolute inset-0 flex items-center justify-center ${tabs ? 'bg-black/75' : backdrop}`}
      style={{ zIndex: z, containerType: 'size' }}
    >
      {tabs ? (
        <div className="relative" style={{ width: size?.w, height: size?.h, marginTop: BAND_H }}>
          <MenuTabBand value={tabs} />
          <div className={`${box} h-full w-full`} style={{ zoom: size?.zoom }}>
            {/* les fenêtres ouvertes par-dessus (évolution, Coffret...) n'ont pas d'onglets */}
            <MenuTabsContext.Provider value={null}>{children}</MenuTabsContext.Provider>
          </div>
        </div>
      ) : (
        <div
          className={box}
          style={
            wide
              ? size ? { width: size.w / size.zoom, height: size.h / size.zoom, zoom: size.zoom } : undefined
              : fit
                ? { width: '94cqmin', maxHeight: '94cqh' }
                : { width: '94cqmin', height: '94cqmin' }
          }
        >
          {children}
        </div>
      )}
    </div>
  )
}
