// Sceaux des Balls lus dans la ROM : table des sortes, étals du marché, noms et images de l'éditeur.
import { canvas } from '../../../shared/dsImg'
import { SEAL_COUNT } from '../../../shared/sinnohSeals'
import { readArm9 } from '../ndsIcons'
import { dsWord } from '../dsLang'
import type { NdsRom } from '../ndsRom'
import { dsPng } from '../dsSprites'
import { isHgss } from '../hgss/hgssRom'
import { TEXT_ARCHIVE } from './gen4Names'
import { readGen4Text } from './gen4Text'
import { cellImage, chars, drawScreen, palette, readScreen } from './gen4UiGfx'

export interface SealKind {
  name: number // rang du nom dans la banque de texte
  member: number // image dans l'archive des capsules
  particle: number // effet à la sortie de la Ball (pour le combat)
  price: number // prix à l'étal
  letter: boolean // lettre : délai fixe à la sortie
}

const ARCHIVE = 'application/custom_ball/data/cb_data.narc'
// rangs dans l'archive : [Platine, HeartGold]
const AT = {
  edit: [282, 10], list: [284, 12], editTiles: [267, 7], listTiles: [268, 8], editPal: [287, 1], listPal: [288, 2],
  sealCell: [93, 37], sealPal: [293, 6], capsuleCell: [174, 19], capsuleChars: [266, 17], capsulePal: [286, 3]
}
const HG_PRICE = 100 // HeartGold n'a pas de prix par sorte

/** 81 entrées à la file (rang = numéro du sceau) : 10 octets à Platine, 4 à HeartGold ; l'octet « nom » désigne la banque. */
export function findSealKinds(a: Buffer, hgss: boolean): SealKind[] {
  const [step, name] = hgss ? [4, 1] : [10, 2]
  outer: for (let o = 0; o + step * (SEAL_COUNT + 1) <= a.length; o += 2) {
    const names = new Set<number>()
    for (let i = 0; i <= SEAL_COUNT; i++) {
      const at = o + step * i
      const n = a[at + name]
      // les quinze premiers noms se suivent ; ensuite Platine intercale un sceau ajouté après coup
      if (n > SEAL_COUNT || names.has(n) || (i < 16 && n !== i)) continue outer
      names.add(n)
      if (i > 0 && (hgss ? a[at] <= a[o] || (i < 7 && a[at + 2] !== a[o + 2] + i - 1) : a.readUInt16LE(at + 6) > 999 || (i < 7 && !a.readUInt16LE(at + 6)))) continue outer
    }
    return Array.from({ length: SEAL_COUNT + 1 }, (_, i) => {
      const at = o + step * i
      const own = { name: a[at + name] }
      return hgss
        ? { ...own, member: a[at], particle: a[at + 2], price: HG_PRICE, letter: i > 0 && a[at + 3] === 0 }
        : { ...own, member: a.readUInt16LE(at), particle: a[at + 4], price: a.readUInt16LE(at + 6), letter: a[at + 5] === 1 }
    })
  }
  throw new Error('table des sceaux introuvable')
}

/** Les sept étals du marché : sept pointeurs vers des listes de sept sceaux terminées par 0xFFFF (rang = numéro d'étal). */
export function findSealStalls(a: Buffer, base: number): number[][] {
  const list = (at: number): number[] | null => {
    if (at < 0 || at + 16 > a.length || a.readUInt16LE(at + 14) !== 0xffff) return null
    const ids = Array.from({ length: 7 }, (_, i) => a.readUInt16LE(at + 2 * i))
    return ids.every((n) => n >= 1 && n <= SEAL_COUNT) && new Set(ids).size === 7 ? ids : null
  }
  for (let o = 0; o + 28 <= a.length; o += 4) {
    const ats = Array.from({ length: 7 }, (_, i) => a.readUInt32LE(o + 4 * i) - base)
    if (new Set(ats).size === 7 && ats.every((p) => list(p))) return ats.map((p) => list(p)!)
  }
  throw new Error('étals de sceaux introuvables')
}

export interface SealBanks { names: number; plurals: number; put: [bank: number, line: number]; choose: number }

/** Banques de texte : noms (singulier, pluriel), message d'achat et messages de l'éditeur. -1 si absente. */
export function findSealBanks(banks: string[][], rom: { code: string }): SealBanks {
  const w = dsWord(rom)
  const named = (t: string[]): boolean => t.length === SEAL_COUNT + 1 && w(/Cœur A/, /Heart Seal A/).test(t[1] ?? '')
  const bought = (s: string): boolean => w(/placez\s+votre\s+achat[^]*Sceaux/, /You placed[^]*Seal Case/).test(s)
  const put = banks.findIndex((t) => t.some(bought))
  const picked = (x: string): boolean => x.startsWith(w('Choisissez une capsule', 'Choose a capsule'))
  return {
    names: banks.findIndex(named),
    plurals: banks.map(named).lastIndexOf(true),
    put: [put, put < 0 ? 0 : banks[put].findIndex(bought)],
    choose: banks.findIndex((t) => t.some(picked))
  }
}

export interface Gen4Seals {
  kinds: SealKind[]
  stalls: number[][]
  names: string[]
  texts: { choose: string; put: string; full: string }
}

const cache = new WeakMap<NdsRom, Gen4Seals>()

export function readGen4Seals(rom: NdsRom): Gen4Seals {
  let got = cache.get(rom)
  if (got) return got
  const a = readArm9(rom)
  const banks = rom.narc(TEXT_ARCHIVE).map(readGen4Text)
  const at = findSealBanks(banks, rom)
  const flat = (s: string | undefined): string => (s ?? '').replace(/\{[^}]*\}/g, '').replace(/[\n\r\f]+/g, ' ').trim()
  got = {
    kinds: findSealKinds(a, isHgss(rom)),
    stalls: findSealStalls(a, rom.read(0x28, 4).readUInt32LE(0)),
    names: [],
    texts: { choose: flat(banks[at.choose]?.find((x) => x.startsWith(dsWord(rom)('Choisissez une capsule', 'Choose a capsule')))), put: flat(banks[at.put[0]]?.[at.put[1]]?.replace(dsWord(rom)(/(?!)/, /the \{10a:[^}]*\}/), 'your purchase')), full: flat(banks[at.put[0]]?.[at.put[1] + 1]) }
  }
  got.names = got.kinds.map((k) => flat(banks[at.names]?.[k.name]))
  cache.set(rom, got)
  return got
}

export interface SealImages { edit: string; plain: string; capsule: string; seals: string[] }

const images = new WeakMap<NdsRom, SealImages>()

export function sealImages(rom: NdsRom): SealImages {
  let got = images.get(rom)
  if (got) return got
  const files = rom.narc(ARCHIVE)
  const hg = isHgss(rom) ? 1 : 0
  const file = (k: keyof typeof AT): Buffer => files[AT[k][hg]]
  const screen = (scr: keyof typeof AT, tiles: keyof typeof AT, pal: keyof typeof AT): string =>
    dsPng(drawScreen(canvas(256, 192), readScreen(file(scr)), { chars: chars(file(tiles)), pal: palette(file(pal)) }))
  got = {
    edit: screen('edit', 'editTiles', 'editPal'),
    plain: screen('list', 'listTiles', 'listPal'),
    capsule: dsPng(cellImage(file('capsuleCell'), file('capsuleChars'), palette(file('capsulePal')))),
    seals: readGen4Seals(rom).kinds.map((k, i) => (i ? dsPng(cellImage(file('sealCell'), files[k.member], palette(file('sealPal')))) : ''))
  }
  images.set(rom, got)
  return got
}
