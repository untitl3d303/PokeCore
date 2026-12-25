// Fenêtres de la boîte de texte du combat (menu d'actions, attaques, PP/type) : comme à la console, elles portent
// le cadre choisi par le joueur. Image de 240x144 = trois dispositions de 240x48 ; la partie bleue ne change pas.

// Fenêtres en pixels : disposition 1 (menu) puis disposition 2 (attaques, PP/type).
export const TEXTBOX_WINDOWS = [
  { x: 120, y: 48, w: 120, h: 48 },
  { x: 0, y: 96, w: 160, h: 48 },
  { x: 160, y: 96, w: 80, h: 48 }
]

export interface TileCopy {
  sx: number // morceau de 8x8 dans le cadre de 24x24
  sy: number
  dx: number
  dy: number
}

/** Les morceaux à poser : coins, bords et milieu répétés, jamais étirés. Sous chacun, du noir (fond de la console). */
export function textboxFrameTiles(): TileCopy[] {
  const part = (at: number, size: number): number => (at === 0 ? 0 : at === size - 8 ? 16 : 8)
  return TEXTBOX_WINDOWS.flatMap((win) =>
    Array.from({ length: (win.w / 8) * (win.h / 8) }, (_, i) => {
      const x = (i % (win.w / 8)) * 8
      const y = Math.floor(i / (win.w / 8)) * 8
      return { sx: part(x, win.w), sy: part(y, win.h), dx: win.x + x, dy: win.y + y }
    })
  )
}
