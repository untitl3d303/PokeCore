// Concours (Émeraude) : tableaux (cadres, palettes, légendes) et gagnants par défaut du Hall, lus dans la ROM par structure.
// Ancre : la fenêtre de légende (modèle de fenêtre de 8 octets : fond 1, x 2, y 14, largeur 26, hauteur 4, palette 15, bloc 1) ; le code du
// tableau est dans les fonctions voisines de la citation de ce modèle :
// - cadres : décompressions RL vers le début de la mémoire vidéo ; les flux se suivent dans la ROM (5 jeux de tuiles + Hall, puis 5 grilles + Hall) ;
// - palette : copie de 256 octets vers la palette 0 ; légendes : phrase du Hall (3 variables) et table de 15 phrases du Musée ;
// - gagnants par défaut : 8 enregistrements de 32 octets (aucun hasard, numéro de dresseur 0xFFFF).
import { romLiterals, thumbCalls } from '@shared/romScan'
import type { DefaultWinner, PaintingGfx } from '@shared/contestHallGfx'
import { nationalOf } from '@shared/dexOrder'
import { engineOf, type Reader } from './gbaMaps'
import { decode } from './gbaText'
import { isRl, rlBytes, rlEnd } from './gbaRl'
import { BASE } from './gbaSpriteKit'

const b64 = (u: Uint8Array): string => Buffer.from(u).toString('base64')
const SPAN = 0x1800
const WINDOW = [1, 2, 14, 26, 4, 15, 1, 0]
const VRAM = 0x06000000
const FRAME_STREAMS = 12 // 6 jeux de tuiles puis 6 grilles
const STR = (n: number): string => `{STR${n}}`

// Citation du modèle de fenêtre (mot-pointeur dans un pool de littéraux)
function windowRefs(r: Reader): number[] {
  const out: number[] = []
  for (let t = 0; t + 8 <= r.rom.length; t += 4) {
    if (!WINDOW.every((b, i) => r.u8(t + i) === b)) continue
    const word = (BASE + t) >>> 0
    for (let o = 0; o + 4 <= r.rom.length; o += 4) if (r.u32(o) === word) out.push(o)
  }
  return out
}

export function paintingFuncs(r: Reader): number[] {
  const set = new Set<number>()
  for (const ref of windowRefs(r)) for (let a = Math.max(0, ref - SPAN) & ~1; a < ref + SPAN; a += 2) if ((r.u16(a) & 0xff00) === 0xb500) set.add(BASE + a)
  return [...set].sort((a, b) => a - b)
}

const textOf = (r: Reader, v: number): string => (r.isPtr(v) ? decode(r, r.off(v), true) ?? '' : '')

export function extractPaintingGfx(r: Reader): PaintingGfx | null {
  if (engineOf(r) !== 'emerald') return null
  const funcs = paintingFuncs(r)
  let tilesAt = 0
  let palAt = 0
  for (const f of funcs) {
    const calls = thumbCalls(r.rom, f, 700).calls
    const tiles = calls.filter((c) => c.args[1] === VRAM && isRl(r, c.args[0]))
    if (tiles.length < 6) continue
    tilesAt = Math.min(...tiles.map((c) => c.args[0]!))
    const pal = calls.find((c) => c.args[1] === 0 && c.args[2] === 0x100 && r.isPtr(c.args[0] ?? 0))
    palAt = pal?.args[0] ?? 0
    break
  }
  if (!tilesAt || !palAt) return null
  // les 12 flux se suivent : tuiles Sang-froid..Robustesse, Hall, puis les grilles dans le même ordre
  const streams: Uint8Array[] = []
  let p = tilesAt
  for (let i = 0; i < FRAME_STREAMS; i++) {
    if (!isRl(r, p)) return null
    streams.push(rlBytes(r, p))
    p = rlEnd(r, p)
  }
  const tiles = streams.slice(0, 6)
  const maps = streams.slice(6)
  if (!maps.every((m) => m.length === 0x800)) return null
  const pal = Array.from({ length: 128 }, (_, i) => r.u16(r.off(palAt) + i * 2) & 0x7fff)
  // légendes : phrases des fonctions voisines
  let hall = ''
  let museum: string[] | null = null
  for (const f of funcs) {
    for (const v of romLiterals(r.rom, f, 400)) {
      if (!r.isPtr(v)) continue
      const t = textOf(r, v)
      if (!hall && t.includes(STR(1)) && t.includes(STR(2)) && t.includes(STR(3)) && t.length < 60) hall = t
      if (!museum && r.isPtr(r.u32(r.off(v)))) {
        const list = Array.from({ length: 15 }, (_, i) => textOf(r, r.u32(r.off(v) + i * 4)))
        if (list.every((s) => s.length > 3 && s.includes(STR(1)))) museum = list
      }
    }
  }
  if (!hall || !museum) return null
  return { pal, tiles: tiles.map(b64), maps: maps.map(b64), hallCaption: hall, museumCaptions: museum }
}

// Gagnants par défaut : 8 enregistrements de 32 octets (personnalité 0, dresseur 0xFFFF, espèce, catégorie, surnom 11 octets, dresseur 8 octets, rang)
export function extractDefaultWinners(r: Reader, order: readonly number[] | null): DefaultWinner[] | null {
  if (engineOf(r) !== 'emerald') return null
  for (let o = 0; o + 8 * 32 <= r.rom.length; o += 4) {
    let ok = true
    for (let k = 0; k < 8 && ok; k++) {
      const b = o + k * 32
      const sp = r.u16(b + 8)
      ok = r.u32(b) === 0 && r.u32(b + 4) === 0xffff && sp >= 1 && sp <= 440 && r.u8(b + 10) < 5 && r.u8(b + 30) < 4 && r.u8(b + 11) >= 0xa1 && r.u8(b + 22) >= 0xa1
    }
    if (!ok) continue
    return Array.from({ length: 8 }, (_, k) => {
      const b = o + k * 32
      return { species: nationalOf(order, r.u16(b + 8)), category: r.u8(b + 10), rank: r.u8(b + 30), nickname: decode(r, b + 11, true) ?? '', trainer: decode(r, b + 22, true) ?? '' }
    })
  }
  return null
}
