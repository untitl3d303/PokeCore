// HeartGold : dessins de terrain des créatures qui suivent le héros. Trois tables, trouvées par leur forme :
// « espèce -> rang du dessin » (494 nombres croissants du code principal), « espèce à dessin femelle » (493
// booléens) et les apparences du monde (la longue suite de planches consécutives). `rom` = la vue rendue par asGen4.
import type { SpriteSheet } from '../../../shared/maps'
import type { NdsRom } from '../ndsRom'
import { overworldImages } from '../gen4/gen4Overworld'
import { toSheet } from '../gen4/sinnohSheets'
import { hgssLookTable } from './hgssLooks'

const SPECIES = 493
const SIZES = 'a/1/4/1' // fiche de 4 octets par dessin : le 2e vaut 1 pour les grandes créatures

export interface FollowerTables {
  lut: number[] // rang du premier dessin de l'espèce (indice = numéro national)
  female: boolean[] // l'espèce a un dessin femelle (indice = numéro national)
  base: number // apparence du premier dessin
  total: number // nombre de dessins
  big: boolean[] // indice = rang du dessin
}

/** Suites de 494 u16 : 0, 0, puis strictement croissants. */
function modelLuts(code: Buffer): number[][] {
  const out: number[][] = []
  for (let o = 0; o + (SPECIES + 1) * 2 <= code.length; o += 2) {
    if (code.readUInt32LE(o) !== 0) continue
    let prev = 0
    let k = 2
    for (; k <= SPECIES; k++) {
      const v = code.readUInt16LE(o + k * 2)
      if (v <= prev || v - prev > 40) break
      prev = v
    }
    if (k > SPECIES) out.push(Array.from({ length: SPECIES + 1 }, (_, i) => code.readUInt16LE(o + i * 2)))
  }
  return out
}

/** 493 booléens (u16) dont chaque « vrai » tombe sur une espèce à deux dessins. */
function femaleTables(code: Buffer, lut: number[]): boolean[][] {
  const out: boolean[][] = []
  for (let o = 0; o + SPECIES * 2 <= code.length; o += 2) {
    let ones = 0
    let k = 0
    for (; k < SPECIES; k++) {
      const v = code.readUInt16LE(o + k * 2)
      if (v > 1 || (v === 1 && k < SPECIES - 1 && lut[k + 2] - lut[k + 1] !== 2)) break
      ones += v
    }
    if (k === SPECIES && ones >= 10) out.push([false, ...Array.from({ length: SPECIES }, (_, i) => code.readUInt16LE(o + i * 2) === 1)])
  }
  return out
}

/** Plus longue suite d'apparences qui se suivent avec des planches qui se suivent. */
function followerRun(looks: Map<number, { file: number }>): { base: number; length: number } {
  const ids = [...looks.keys()].sort((a, b) => a - b)
  let best = { base: 0, length: 0 }
  let start = 0
  for (let i = 1; i <= ids.length; i++) {
    if (i < ids.length && ids[i] === ids[i - 1] + 1 && looks.get(ids[i])!.file === looks.get(ids[i - 1])!.file + 1) continue
    if (i - start > best.length) best = { base: ids[start], length: i - start }
    start = i
  }
  return best
}

const cache = new WeakMap<NdsRom, FollowerTables>()

export function followerTables(rom: NdsRom): FollowerTables {
  const known = cache.get(rom)
  if (known) return known
  const h = rom.read(0x20, 0x10)
  const code = rom.read(h.readUInt32LE(0), h.readUInt32LE(12))
  const found = modelLuts(code).flatMap((lut) => femaleTables(code, lut).map((female) => ({ lut, female })))
  if (found.length !== 1) throw new Error(`créatures qui suivent : ${found.length} tables au lieu d'une`)
  const { lut, female } = found[0]
  const { base, length } = followerRun(hgssLookTable(rom))
  const sizes = rom.narc(SIZES)
  if (length <= lut[SPECIES] || sizes.length !== length || sizes.some((s) => s.length < 4)) throw new Error('créatures qui suivent : dessins incomplets')
  const t = { lut, female, base, total: length, big: sizes.map((s) => s[1] === 1) }
  cache.set(rom, t)
  return t
}

export interface FollowerWho {
  dex: number
  female?: boolean
  form?: number // rang de forme du jeu
  shiny?: boolean
}

/** Rang du dessin selon l'espèce, le sexe et la forme. */
export function followerModel(t: FollowerTables, who: FollowerWho): number {
  const s = who.dex >= 1 && who.dex <= SPECIES ? who.dex : 1
  const count = (s < SPECIES ? t.lut[s + 1] : t.total) - t.lut[s]
  if (t.female[s]) return t.lut[s] + (who.female ? 1 : 0)
  const form = who.form ?? 0
  return t.lut[s] + (form > 0 && form < count ? form : 0)
}

export interface FollowerSheet extends SpriteSheet {
  big: boolean // trop grande pour les intérieurs
}

/** 8 images : dos, face, gauche, droite (deux poses chacune). Chromatique = 2e palette de la planche. */
export function followerSheet(rom: NdsRom, who: FollowerWho): FollowerSheet | null {
  const t = followerTables(rom)
  const model = followerModel(t, who)
  const look = hgssLookTable(rom).get(t.base + model)
  const images = look ? overworldImages(rom, look.file, who.shiny ? 1 : 0) : []
  return images.length === 8 ? { ...toSheet(images), big: t.big[model] } : null
}
