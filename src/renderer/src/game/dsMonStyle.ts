// Animation DS : effets sur les images des monstres posés directement sur la page à chaque image (sans repasser par
// React, qui redessinerait tout l'écran de combat 60 fois par seconde et ferait saccader la caméra).
// Chaque image de monstre porte data-dspos (place DS), data-dssize (côté du cadre, pixels de la scène) et
// data-dsorigin (sol du monstre dans le cadre). Propriétés CSS séparées (translate, rotate, scale) : elles s'ajoutent
// aux transform déjà utilisés (rappel, coups) sans les écraser.
import type { DsMonFx } from '@shared/dsEffect/monFx'

/** Attributs à poser sur le cadre d'un monstre. */
export function dsTagAttrs(pos: number, size: number, origin: string | undefined): Record<string, string> {
  const a: Record<string, string> = { 'data-dspos': String(pos), 'data-dssize': String(size) }
  if (origin) a['data-dsorigin'] = origin
  return a
}

/** Applique (ou efface, f absent) les effets DS sur le cadre d'un monstre. */
export function applyDsMon(el: HTMLElement, f: DsMonFx | null | undefined): void {
  const s = el.style
  if (!f) {
    s.translate = s.rotate = s.scale = s.transformOrigin = s.visibility = s.opacity = ''
    return
  }
  const size = Number(el.dataset.dssize) || 64
  // caméra tout près ou monstre loin hors champ (le joueur quand la caméra fonce vers l'adversaire) : caché
  const away = Math.abs(f.x) > 600 || Math.abs(f.y) > 400 || Math.max(Math.abs(f.scale[0]), Math.abs(f.scale[1])) > 12
  s.visibility = f.hidden || away ? 'hidden' : ''
  if (away) return
  s.transformOrigin = el.dataset.dsorigin ?? ''
  s.translate = `${((f.x / size) * 100).toFixed(3)}% ${((f.y / size) * 100).toFixed(3)}%`
  s.rotate = f.rot ? `${f.rot.toFixed(2)}deg` : ''
  s.scale = f.scale[0] === 1 && f.scale[1] === 1 ? '' : `${f.scale[0].toFixed(4)} ${f.scale[1].toFixed(4)}`
  s.opacity = f.alpha < 1 ? String(f.alpha) : ''
}
