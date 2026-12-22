// Écrans Équipe et Sac de la ROM, tels que lus par gbaMenuScreens (couleurs en #rrggbb).
export interface MenuScreenInfo {
  party: {
    ink: string // texte des cases
    shade: string // son ombre
    male: [string, string]
    female: [string, string]
    hp: Record<'green' | 'yellow' | 'red' | 'empty', [string, string]> // ligne du haut, puis les deux du bas
  }
  // disposition de l'écran Sac ; Hoenn : couleurs [encre, ombre] des textes et du nom de la poche
  bag: { kind: 'kanto' | 'hoenn'; text?: [string, string]; title?: [string, string] }
}

// Images envoyées à la fenêtre (données PNG), par nom de fichier sans « .png ».
export const MENU_IMAGES = ['party-bg', 'party-cancel', 'party-main', 'party-wide', 'party-ball', 'party-status', 'party-hold', 'bag-bg', 'bag', 'bag-dot', 'menu-arrows'] as const
export type MenuImage = (typeof MENU_IMAGES)[number]
export interface MenuScreens {
  info: MenuScreenInfo
  images: Partial<Record<MenuImage, string>>
}
