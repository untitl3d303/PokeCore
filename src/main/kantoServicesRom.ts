// Lectures dans la ROM Rouge Feu / Vert Feuille pour les services de Kanto : bonheur du massage, images de fossiles
// du musée, format des records de taille, chance du 1er monstre. Tout part de la table gSpecials.
import { FOSSIL_OPEN, DAISY_MASSAGE, LEAD_FRIENDSHIP } from '@shared/kantoServices'
import { KANTO_SIZE, SIZE_IMPERIAL } from '@shared/kantoSize'
import { engineOf, type Reader } from './gbaMaps'
import { specialFunc } from './romSpecialScan'
import { runLeadMonSpecial } from './romLeadMon'
import { encodePng } from './png'

const BASE = 0x08000000
const POINTS: Record<number, string> = { 0xad: '.', 0xb8: ',' } // codes du texte du jeu
const func = (r: Reader, id: number): number | null => (engineOf(r) === 'firered' ? specialFunc(r, id) : null)
const inRom = (r: Reader, v: number): boolean => v >= BASE && v < BASE + r.rom.length

// ldr r<reg>, [pc, #n] : registre et valeur lue
function ldr(r: Reader, o: number): { reg: number; value: number } | null {
  const h = r.u16(o)
  if ((h & 0xf800) !== 0x4800) return null
  return { reg: (h >> 8) & 7, value: r.u32(((o + 4) & ~3) + (h & 255) * 4) }
}
// bl : cible (décalage dans la ROM) ou null
function bl(r: Reader, o: number): number | null {
  const h = r.u16(o)
  const l = r.u16(o + 2)
  if ((h & 0xf800) !== 0xf000 || (l & 0xf800) !== 0xf800) return null
  const hi = h & 0x400 ? (h & 0x7ff) - 0x800 : h & 0x7ff
  return o + 4 + hi * 4096 + (l & 0x7ff) * 2
}
const calls = (r: Reader, f: number, len: number): number[] => {
  const out: number[] = []
  for (let o = f; o < f + len; o += 2) {
    const t = bl(r, o)
    if (t !== null) { out.push(t); o += 2 }
  }
  return out
}

// GetLeadMonFriendship : exécutée dans la ROM avec le bonheur du monstre de tête (crans 0 à 6 du jeu).
export function leadFriendship(r: Reader, friendship: number): number | null {
  if (engineOf(r) !== 'firered') return null
  return runLeadMonSpecial(r, LEAD_FRIENDSHIP, friendship)?.result ?? null
}

// DaisyMassageServices -> AdjustFriendship(monstre, événement) : la table des gains (3 paliers par événement, signés)
// est le pointeur chargé juste avant « événement * 3 ».
export function massageDeltas(r: Reader): number[] | null {
  const f = func(r, DAISY_MASSAGE)
  if (f === null) return null
  let event = -1
  let adjust: number | null = null
  for (let o = f; o < f + 0x20 && adjust === null; o += 2) {
    const h = r.u16(o)
    if ((h & 0xff00) === 0x2100) { event = h & 255; const t = bl(r, o + 2); if (t !== null) adjust = t }
  }
  if (adjust === null || event < 0) return null
  for (let o = adjust; o < adjust + 0x140; o += 2) {
    const l = ldr(r, o)
    if (!l || !inRom(r, l.value) || (r.u16(o + 2) & 0xffc0) !== 0x0040) continue // puis lsl rX, rEvent, #1
    const at = l.value - BASE + event * 3
    const row = [0, 1, 2].map((i) => (r.u8(at + i) << 24) >> 24)
    if (row.every((d) => d > 0 && d <= 10)) return row
  }
  return null
}

// OpenMuseumFossilPic : paires (feuille de sprite 64x64, palette) dans l'ordre des espèces comparées.
export function fossilPic(r: Reader, species: number): string | null {
  const f = func(r, FOSSIL_OPEN)
  if (f === null) return null
  const wanted: number[] = []
  const sheets: number[] = []
  const pals: number[] = []
  for (let o = f; o < f + 0x110; o += 2) {
    const h = r.u16(o)
    if ((h & 0xff00) === 0x2800 && (h & 255) > 100 && (h & 255) < 255 && !wanted.includes(h & 255)) wanted.push(h & 255)
    const l = ldr(r, o)
    if (!l || l.reg !== 0 || !inRom(r, l.value) || l.value & 1) continue
    const at = l.value - BASE
    const data = r.u32(at)
    if (inRom(r, data) && r.u16(at + 4) === 0x800) sheets.push(data - BASE)
    else if (sheets.length > pals.length) pals.push(at)
  }
  const i = wanted.indexOf(species)
  if (i < 0 || i >= sheets.length || i >= pals.length) return null
  const colors = Array.from({ length: 16 }, (_, k) => r.u16(pals[i] + k * 2))
  const rgb = Buffer.alloc(64 * 64 * 3)
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) {
      const byte = r.u8(sheets[i] + ((y >> 3) * 8 + (x >> 3)) * 32 + (y & 7) * 4 + ((x & 7) >> 1))
      const ci = x & 1 ? byte >> 4 : byte & 15
      const c = ci === 0 ? 0x7fff : colors[ci] // transparent : le blanc de la fenêtre
      const p = (y * 64 + x) * 3
      rgb[p] = Math.round(((c & 31) * 255) / 31)
      rgb[p + 1] = Math.round((((c >> 5) & 31) * 255) / 31)
      rgb[p + 2] = Math.round((((c >> 10) & 31) * 255) / 31)
    }
  return encodePng(64, 64, rgb).toString('base64')
}

// Format des records : GetMagikarpSizeRecordInfo -> (espèce, record) -> mise en texte. Celle-ci charge le séparateur
// décimal ; les ROM anglaises la précèdent d'une conversion en pouces (division par 254).
export function sizeFormat(r: Reader): number | null {
  const f = func(r, KANTO_SIZE.magikarp.info)
  if (f === null) return null
  for (const helper of calls(r, f, 0x14))
    for (const format of calls(r, helper, 0x24)) {
      let imperial = false
      let tens = false
      for (let o = format; o < format + 0x40; o += 2) {
        const h = r.u16(o)
        if ((h & 0xf8ff) === 0x20fe) imperial = true // mov rX, #254
        if ((h & 0xf8ff) === 0x200a) tens = true // mov rX, #10
        const l = tens ? ldr(r, o) : null
        if (l && inRom(r, l.value)) {
          const at = l.value - BASE
          const point = r.u8(at + 1) === 0xff ? POINTS[r.u8(at)] : undefined
          if (point) return (imperial ? SIZE_IMPERIAL : 0) + point.charCodeAt(0)
        }
      }
    }
  return null
}
