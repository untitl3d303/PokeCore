// Entrées en combat à « séquence » de Blanc 2 : Champions, Conseil, rivaux, N, légendaires, grottes et sable. Une table du
// code dit quelle séquence 3D (a/1/1/8) et quel nom (textes) ; les portraits (a/2/6/7) et le nom sont posés dans les
// textures du modèle, comme le jeu (liste par séquence dans a/2/6/8). Tables trouvées par leur forme.
import type { CutinData } from '../../../shared/unysCutin'
import { unpacked, type NdsRom } from '../ndsRom'
import type { DsGlyphs } from '../gen4/gen4UiFont'
import { readText } from '../ndsText'
import { readGen5Modules } from './gen5Code'
import { readGen5Cutin } from './gen5Cutin'
import { GEN5_FONT, gen5FontFile, readGen5Font } from './gen5UiFont'

const ROWS = 27 // combats à séquence
const ROW = 12 // séquence u32, nom u32, deux couleurs u16
const NAMES = 368 // banque des noms affichés
const PICS = 'a/2/6/7'
const PICK = 'a/2/6/8'
const ENTRY = 48
/** Portraits du joueur selon le nombre demandé par la fiche (un ou deux personnages) : [image, palette]. */
const HERO: Record<number, readonly [readonly [number, number][], readonly [number, number][]]> = {
  1: [[[0x2f, 0x48]], [[0x32, 0x4a]]],
  2: [[[0x30, 0x49], [0x31, 0x49]], [[0x33, 0x4b], [0x34, 0x4b]]]
}

interface Tables {
  battles: { cutin: number; name: number; ink: number; shade: number }[]
  effects: number[] // classe à part (dans son ordre) -> numéro d'effet
}
const cache = new WeakMap<NdsRom, Tables>()

export function cutinTables(rom: NdsRom): Tables {
  let got = cache.get(rom)
  if (got) return got
  const cards = rom.narc('a/1/1/8').length
  const battles: Tables['battles'][] = []
  const effects: number[][] = []
  for (const { data: d } of readGen5Modules(rom).overlays) {
    // 27 lignes dont la première couleur est le blanc
    for (let o = 0; o + ROWS * ROW <= d.length; o += 4) {
      let n = 0
      while (n < ROWS && d.readUInt16LE(o + n * ROW + 8) === 0x7fff && d.readUInt32LE(o + n * ROW) < cards) n++
      if (n < ROWS) continue
      battles.push(Array.from({ length: ROWS }, (_, i) => ({ cutin: d.readUInt32LE(o + i * ROW), name: d.readUInt32LE(o + i * ROW + 4), ink: d.readUInt16LE(o + i * ROW + 8), shade: d.readUInt16LE(o + i * ROW + 10) })))
      o += ROWS * ROW - 4
    }
    // 32 effets dont les douze premiers se suivent (Champions puis Conseil) puis reviennent en arrière
    for (let o = 0; o + 32 <= d.length; o++) {
      const run = d.subarray(o, o + 32)
      if (run[0] > 1 && run.subarray(0, 12).every((v, i) => v === run[0] + i) && run[12] < run[0] && run[14] === run[12] && run.every((v) => v < 38)) effects.push([...run])
    }
  }
  if (battles.length !== 1 || effects.length !== 1) throw new Error(`entrées en combat : ${battles.length} table(s) de séquences, ${effects.length} d'effets`)
  cache.set(rom, (got = { battles: battles[0], effects: effects[0] }))
  return got
}

/** Numéro d'effet du jeu -> ligne de la table des séquences, ou null. */
export function cutinRow(effect: number): number | null {
  if (effect === 3 || effect === 4) return effect + 22
  if (effect >= 33 && effect <= 35) return effect - 11
  if (effect < 10 || effect > 31) return null
  return effect === 24 ? 15 : effect === 25 ? 14 : effect - 10
}

const rgb = (c: number): number[] => [c & 31, (c >> 5) & 31, (c >> 10) & 31].map((v) => (v << 3) | (v >> 2))

/** Image en tuiles 4 bits (rangées à la suite) recomposée en texture ; la couleur 0 laisse voir derrière. */
function picture(rom: NdsRom, char: number, pal: number, bank: number, w: number, h: number, stride: number, from: number): Uint8Array {
  const arc = rom.narc(PICS)
  const c = Buffer.from(unpacked(arc[char]))
  const p = Buffer.from(unpacked(arc[pal]))
  if (c.toString('latin1', 0, 4) !== 'RGCN' || p.toString('latin1', 0, 4) !== 'RLCN') throw new Error('portrait illisible')
  const out = new Uint8Array(w * h * 256)
  for (let row = 0; row < h; row++)
    for (let col = 0; col < w; col++) {
      const at = 0x30 + (col + row * stride + from) * 32
      for (let i = 0; i < 64; i++) {
        const v = (c[at + (i >> 1)] >> ((i & 1) * 4)) & 15
        if (v) out.set([...rgb(p.readUInt16LE(0x28 + (bank * 16 + v) * 2)), 255], ((row * 8 + (i >> 3)) * w * 8 + col * 8 + (i & 7)) * 4)
      }
    }
  return out
}

const glyphs = new WeakMap<NdsRom, DsGlyphs>()

/** Un nom écrit dans une texture de 128x16, à partir de x (négatif : calé pour finir vers 60, comme le jeu). */
function written(rom: NdsRom, text: string, ink: number, shade: number, fitRight: boolean): Uint8Array {
  let font = glyphs.get(rom)
  if (!font) glyphs.set(rom, (font = readGen5Font(gen5FontFile(rom, GEN5_FONT))))
  const out = new Uint8Array(128 * 16 * 4)
  const width = [...text].reduce((n, ch) => n + (font!.widths.get(ch) ?? 0), 0)
  let x = fitRight ? Math.max(0, 60 - width) : 0
  for (const ch of text) {
    const px = font.glyphs.get(ch)
    for (let i = 0; px && i < 256; i++) {
      const [dx, v] = [x + (i & 15), px[i]]
      if (dx < 128 && (v === '1' || v === '2')) out.set([...rgb(v === '1' ? ink : shade), 255], ((i >> 4) * 128 + dx) * 4)
    }
    x += font.widths.get(ch) ?? 0
  }
  return out
}

export interface CutinPlayer {
  name: string
  female: boolean
  rival?: string
}

/** La séquence de l'effet, portraits et noms posés ; null si l'effet n'en a pas. */
export function gen5BattleCutin(rom: NdsRom, effect: number, player: CutinPlayer): CutinData | null {
  const row = cutinRow(effect)
  if (row === null) return null
  const battle = cutinTables(rom).battles[row]
  const data = readGen5Cutin(rom, battle.cutin)
  if (!data) return null
  const swaps: Record<string, Uint8Array> = {}
  const list = rom.narc(PICK)[battle.cutin]
  if (list && list.length >= 4) {
    const [count, heroes] = [list[0], list[1]]
    for (let i = 0; i < count; i++) {
      const o = 4 + i * ENTRY
      const [, char, pal, bank, w, h, stride, from] = list.subarray(o + 40, o + ENTRY)
      if (w && h) swaps[list.toString('latin1', o, o + 20).replace(/\0[^]*/, '')] = picture(rom, char, pal, bank, w, h, stride, from) // taille nulle : le jeu ne copie rien
    }
    HERO[heroes]?.[player.female ? 1 : 0].forEach(([char, pal], i) => (swaps[`trsw_hero0${i + 1}`] = picture(rom, char, pal, i, 16, 16, 16, 0)))
    if (count || heroes) {
      const names = readText(rom.narc('a/0/0/2')[NAMES])
      // la première ligne est le rival, au nom choisi par le joueur ; un nom à trou reste blanc
      const foe = (row === 0 ? player.rival : names[battle.name]) ?? ''
      swaps.name_up = written(rom, /^[\p{L} .'-]+$/u.test(foe) ? foe : '', battle.ink, battle.shade, false)
      swaps.name_down = written(rom, player.name, battle.ink, battle.shade, true)
    }
  }
  return { ...data, flat: true, swaps }
}
