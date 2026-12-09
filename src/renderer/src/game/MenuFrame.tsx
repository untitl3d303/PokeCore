import type { ReactNode } from 'react'

interface Props {
  children: ReactNode
  z?: 20 | 30 | 40 // couche d'affichage (au-dessus de la carte, du combat...)
  backdrop?: string // classe de la couche sombre derrière le carré
  className?: string // classes du contenu (disposition interne)
  fit?: boolean // hauteur ajustée au contenu (pas de zone vide en bas), au plus 94 % de la hauteur
}

// Cadre commun des menus : un carré centré, de côté = 94 % du plus petit côté de la fenêtre de jeu,
// sur un fond assombri. cqmin = « container query min » : le parent est le conteneur de mesure.
export default function MenuFrame({ children, z = 20, backdrop = 'bg-black/70', className = '', fit = false }: Props) {
  return (
    <div
      className={`absolute inset-0 flex items-center justify-center ${backdrop}`}
      style={{ zIndex: z, containerType: 'size' }}
    >
      <div
        className={`hud-menu flex flex-col gap-3 overflow-y-auto overflow-x-hidden rounded-2xl border border-slate-700 bg-slate-900 p-4 text-slate-100 shadow-2xl ${className}`}
        style={fit ? { width: '94cqmin', maxHeight: '94cqh' } : { width: '94cqmin', height: '94cqmin' }}
      >
        {children}
      </div>
    </div>
  )
}
