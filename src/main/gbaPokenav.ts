// Tutoriel du PokéNav (Émeraude, sortie de Devon à Mérouville) : textes lus dans la ROM.
// - faux menu Start (special EM472) : liste de choix n° 86 de la table des multichoice (DEX ... RETOUR ; la 5e
//   ligne est vide, le jeu y écrit le nom du joueur) ;
// - M. Rochard dans le Match Call (special EM471) : en-tête de 16 octets {type 0, lieu, drapeau 0xFFFF, description,
//   nom, textes} ; textes = suite de {texte, drapeau qui le rend disponible, drapeau posé après l'appel} (8 octets),
//   finie par {0, 0xFFFF, 0xFFFF}. Retrouvé par sa forme : 1er texte toujours disponible, il pose le drapeau qui rend
//   le 2e disponible (« M. Rochard t'a déjà parlé »).
import type { PokenavTutorial, MatchCallText } from '@shared/pokenav'
import type { Reader } from './gbaMaps'
import { extractMultichoice } from './gbaMultichoice'
import { decode } from './gbaText'

const FORCED_START_MENU = 86 // MULTI_FORCED_START_MENU : numéro de la liste lue par le special EM472
const NONE = 0xffff

export function readTexts(r: Reader, at: number): MatchCallText[] | null {
  const out: MatchCallText[] = []
  for (let i = 0; i < 16; i++) {
    const o = at + i * 8
    if (o + 8 > r.rom.length) return null
    const p = r.u32(o)
    const avail = r.u16(o + 4)
    const set = r.u16(o + 6)
    if (p === 0) return avail === NONE && set === NONE && out.length >= 2 ? out : null
    if (!r.isPtr(p)) return null
    const text = decode(r, r.off(p))
    if (!text) return null
    out.push({ text, avail, set })
  }
  return null
}

export function findMrStone(r: Reader): PokenavTutorial['mrStone'] | null {
  for (let o = 0; o + 16 <= r.rom.length; o += 4) {
    if (r.u8(o) !== 0 || r.u16(o + 2) !== NONE) continue
    const desc = r.u32(o + 4)
    const name = r.u32(o + 8)
    const data = r.u32(o + 12)
    if (!r.isPtr(desc) || !r.isPtr(name) || !r.isPtr(data)) continue
    const d = r.off(data)
    if (d + 16 > r.rom.length || r.u16(d + 4) !== NONE || r.u16(d + 6) === NONE || r.u16(d + 12) !== r.u16(d + 6)) continue
    const texts = readTexts(r, d)
    if (!texts) continue
    const n = decode(r, r.off(name), true)
    const ds = decode(r, r.off(desc), true)
    if (n && ds) return { name: n, desc: ds, texts }
  }
  return null
}

export function extractPokenavTutorial(r: Reader): PokenavTutorial | null {
  const lists = extractMultichoice(r)
  const startMenu = lists?.[FORCED_START_MENU]
  const mrStone = findMrStone(r)
  if (!startMenu || startMenu.length !== 8 || !mrStone) return null
  return { startMenu, mrStone }
}
