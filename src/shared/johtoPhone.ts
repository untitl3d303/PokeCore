// Téléphone de Johto : ce que la fenêtre et le lecteur de la ROM partagent. Les numéros sont ceux du jeu.
import { blit, canvas, inkBox, textW, write, type Img } from './dsImg'
import { menuBox } from './dsBoxes'
import type { DsUi } from './dsUi'

export const PHONE = { mom: 0, elm: 1, oak: 2, baoba: 24 } as const

export interface PhoneCaller {
  name: string
  art: Img | null // portrait tel qu'il est dans la ROM, sans agrandissement
}

const PERSON_MAX = 40 // au plus ce côté : personnage de la carte, agrandi trois fois (tous à la même échelle)
const tile = (n: number): number => Math.ceil(n / 8) * 8

/** Portrait sans ses marges, agrandi par un nombre entier. */
export function enlarge(art: Img): Img {
  const ink = inkBox(art)
  if (ink.w <= 0) return canvas(1, 1)
  const k = Math.max(art.width, art.height) <= PERSON_MAX ? 3 : 1
  const out = canvas(ink.w * k, ink.h * k)
  for (let y = 0; y < out.height; y++)
    for (let x = 0; x < out.width; x++) {
      const at = ((ink.y + Math.floor(y / k)) * art.width + ink.x + Math.floor(x / k)) * 4
      out.rgba.set(art.rgba.subarray(at, at + 4), (y * out.width + x) * 4)
    }
  return out
}

/** Fiche du correspondant : cadre des menus, portrait, nom. */
export function phoneCard(ui: DsUi<Img>, caller: PhoneCaller): Img {
  const art = caller.art && enlarge(caller.art)
  const font = ui.fonts.system
  const nameW = textW(font, caller.name)
  const w = tile(Math.max(art?.width ?? 0, nameW) + 24)
  const artH = art ? art.height + 4 : 0
  const h = tile(artH + 32)
  const out = menuBox(ui, w, h)
  if (art) blit(out, art, Math.floor((w - art.width) / 2), 8)
  write(out, font, caller.name, Math.floor((w - nameW) / 2), h - 24, ui.fonts.dialog)
  return out
}
