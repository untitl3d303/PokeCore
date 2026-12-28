// Rubans, empreintes, Jardin Trophée et meubles de la villa, lus dans la ROM de Platine (tables trouvées par leur forme).
import { RIBBON, TROPHY_MONS, TROPHY_VARS, VILLA_KINDS, type VillaPiece } from '../../../shared/dsGifts'
import { SINNOH_CLEAR } from '../../../shared/sinnohRun/story'
import type { WildTables } from '../../../shared/wild'
import { readZoneHeaders } from './gen4Maps'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { readArm9 } from '../ndsIcons'
import { isHgss } from '../hgss/hgssRom'
import type { NdsRom } from '../ndsRom'
import { BUILD, drawPiece, gymModel } from './gen4GymArt'
import { readGen4Text } from './gen4Text'

const TEXTS = 'msgdata/pl_msg.narc'
const EXTRA = 'arc/encdata_ex.narc'

const memo = <T>(make: (rom: NdsRom) => T): ((rom: NdsRom) => T) => {
  const cache = new WeakMap<NdsRom, T>()
  return (rom) => {
    let v = cache.get(rom)
    if (v === undefined) cache.set(rom, (v = make(rom)))
    return v
  }
}

/** Programme puis modules de code, l'un après l'autre. */
function* codes(rom: NdsRom): Generator<Buffer> {
  yield readArm9(rom)
  for (let i = 0; i < overlayCount(rom); i++) yield readOverlay(rom, i)
}

/** Table des rubans (12 octets : donnée, image, couleurs, nom, description) : numéros de description par ruban. */
export function findRibbonDescs(code: Buffer): number[] | null {
  for (let p = 0; p + RIBBON.count * 12 <= code.length; p += 4) {
    let n = 0
    while (n < RIBBON.count && code.readUInt16LE(p + n * 12 + 8) === n && code.readUInt32LE(p + n * 12) < 256) n++
    if (n === RIBBON.count) return Array.from({ length: n }, (_, k) => code.readUInt16LE(p + k * 12 + 10))
  }
  return null
}

// HeartGold : autre banque (rang lu dans la décompilation, supposé), reconnue à ses 80 noms de rubans
const HGSS_RIBBON_BANK = 424
const isRibbonBank = (t: string[] | undefined): boolean => !!t && t.length > 100 && t.slice(0, 80).filter((s) => /ruban|ribbon|band|cinta|fiocco|リボン|리본/i.test(s)).length >= 60

/** [nom, description] des rubans, par leur rang ; les rubans d'évènement n'ont pas de description fixe. */
export const ribbonNames = memo((rom): string[][] => {
  const banks = rom.narc(TEXTS).map(readGen4Text)
  const bank = !isHgss(rom) ? banks.find((t) => t.length === 403)
    : isRibbonBank(banks[HGSS_RIBBON_BANK]) ? banks[HGSS_RIBBON_BANK] : banks.find(isRibbonBank)
  let descs: number[] | null = null
  for (const code of codes(rom)) if ((descs = findRibbonDescs(code))) break
  if (!bank || !descs) return []
  return descs.map((d, i) => [bank[i] ?? '', (d & 0x8000 ? '' : bank[d] ?? '').replace(/\n/g, ' ')])
})

/** Empreintes : 494 paires (sorte 0 à 5, a une empreinte 0 ou 1). */
export function findFootprints(code: Buffer): { type: number; print: number }[] | null {
  const COUNT = 494
  for (let p = 0; p + COUNT * 4 <= code.length; p += 2) {
    let n = 0
    let prints = 0
    while (n < COUNT && code.readUInt16LE(p + n * 4) <= 5 && code.readUInt16LE(p + n * 4 + 2) <= 1) prints += code.readUInt16LE(p + n++ * 4 + 2)
    if (n === COUNT && prints > 300) return Array.from({ length: n }, (_, i) => ({ type: code.readUInt16LE(p + i * 4), print: code.readUInt16LE(p + i * 4 + 2) }))
  }
  return null
}

export const footprints = memo((rom): { type: number; print: number }[] => {
  for (const code of codes(rom)) {
    const found = findFootprints(code)
    if (found) return found
  }
  return []
})

/** Les 16 créatures possibles du Jardin Trophée : le fichier de 64 octets qui suit les tables des Arbres à Miel. */
export function trophyMons(rom: NdsRom): number[] {
  const file = rom.narc(EXTRA).find((b) => b.length === TROPHY_MONS * 4 && Array.from({ length: TROPHY_MONS }, (_, i) => b.readUInt32LE(i * 4)).every((n) => n > 0 && n <= 493))
  return file ? Array.from({ length: TROPHY_MONS }, (_, i) => file.readUInt32LE(i * 4)) : []
}

export interface VillaSlot {
  kind: number
  solid: boolean
  x: number // px dans la carte
  y: number
  box: [number, number, number, number] // cases bloquées : gauche, haut, droite, bas
}

export interface VillaData {
  models: number[] // fichier de modèle par meuble
  scripts: number[] // script lancé quand on l'examine
  slots: VillaSlot[]
}

const SLOTS = 23
const SIZE = 24

/** Les 23 emplacements (sorte, plein, x, 0, z en 1/4096, cases), précédés des modèles puis des scripts par sorte. */
export function findVilla(code: Buffer): VillaData | null {
  const place = (v: number): boolean => v > 0 && v % 0x800 === 0 && v < 0x200000
  const ok = (q: number): boolean => code.readUInt16LE(q) < VILLA_KINDS && code.readUInt16LE(q + 2) <= 1 && place(code.readInt32LE(q + 4)) && code.readInt32LE(q + 8) === 0 && place(code.readInt32LE(q + 12))
  for (let p = VILLA_KINDS * 8; p + SLOTS * SIZE <= code.length; p += 4) {
    let n = 0
    while (n < SLOTS && ok(p + n * SIZE)) n++
    if (n < SLOTS) continue
    const words = (at: number): number[] => Array.from({ length: VILLA_KINDS }, (_, i) => code.readUInt32LE(at + i * 4))
    return {
      models: words(p - VILLA_KINDS * 8),
      scripts: words(p - VILLA_KINDS * 4),
      slots: Array.from({ length: SLOTS }, (_, i) => {
        const q = p + i * SIZE
        const box = [16, 18, 20, 22].map((o) => code.readInt16LE(q + o)) as VillaSlot['box']
        return { kind: code.readUInt16LE(q), solid: !!code.readUInt16LE(q + 2), x: code.readInt32LE(q + 4) / 4096, y: code.readInt32LE(q + 12) / 4096, box }
      })
    }
  }
  return null
}

export const villaData = memo((rom): VillaData | null => {
  for (const code of codes(rom)) {
    const found = findVilla(code)
    if (found) return found
  }
  return null
})

const TROPHY_ZONE = 'D23R0101' // Jardin Trophée
const TROPHY_SLOTS = [6, 7]

/** Jardin Trophée : après la Ligue (Dex national), les créatures du Manoir prennent les places 6 et 7 des herbes. */
export function withTrophy(rom: NdsRom, zone: number, tables: WildTables | undefined, story: { flags: number[]; vars: Record<number, number> }): WildTables | undefined {
  const land = tables?.land
  if (!land || !story.flags.includes(SINNOH_CLEAR) || readZoneHeaders(rom)[zone]?.name !== TROPHY_ZONE) return tables
  const mons = trophyMons(rom)
  const slots = [...land.slots]
  TROPHY_VARS.forEach((v, i) => {
    const species = mons[(story.vars[v] ?? 0) - 1]
    const at = TROPHY_SLOTS[i]
    if (species && slots[at]) slots[at] = { ...slots[at], species }
  })
  return { ...tables, land: { ...land, slots } }
}

const CHANDELIER = 19
const WALL_ROW = 32 // au-dessus : accroché au mur du fond

/** Les meubles achetés, dessinés ; les cases qu'ils bouchent et leur script. */
export function villaRoom(rom: NdsRom, owned: (kind: number) => boolean): { pieces: VillaPiece[]; solid: { x: number; y: number; script: number }[] } {
  const data = villaData(rom)
  const out: { pieces: VillaPiece[]; solid: { x: number; y: number; script: number }[] } = { pieces: [], solid: [] }
  if (!data) return out
  for (const s of data.slots) {
    if (!owned(s.kind)) continue
    const model = gymModel(rom, BUILD, data.models[s.kind])
    const pic = model && drawPiece(model)
    const [left, top, right, bottom] = s.box
    if (pic) out.pieces.push({ png: pic.png, w: pic.w, h: pic.h, ax: pic.ax, ay: pic.ay, x: s.x, y: s.y, feet: s.solid ? (bottom + 1) * 16 : s.y < WALL_ROW ? null : (Math.floor(s.y / 16) + 1) * 16 + 1, high: s.kind === CHANDELIER })
    if (s.solid) for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) out.solid.push({ x, y, script: data.scripts[s.kind] })
  }
  return out
}
