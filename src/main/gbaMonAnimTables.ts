// Tables de l'entrée animée des créatures (Émeraude), retrouvées par leur forme : aucune adresse écrite ici.
import type { FrameCmd } from '@shared/monAnimRun'
import { findTables, lzSize, type Seg } from './gbaBattle'
import type { Reader } from './gbaMaps'

export interface MonAnimTables {
  funcs: number[] // les mouvements (adresses Thumb)
  ids: number // mouvement de face par espèce (octets)
  delay: number // délai de face par espèce (octets)
  anims: number // suites d'images de face par espèce (pointeurs)
  backSet: number // famille de mouvement de dos par espèce (octets)
  backIds: number // 3 mouvements par famille (selon la nature)
  natureMod: number // 0, 1 ou 2 par nature
  pics: Seg // images de face à deux poses
  back: Seg
  pal: Seg
  shiny: Seg
}

const SPECIES = 412 // espèces internes, emplacement vide compris
const BACK_SETS = 25
const NATURES = 25

export function findMonAnimTables(r: Reader): MonAnimTables | null {
  const rom = r.rom
  const literals = new Set<number>() // adresses de la ROM citées par le code
  for (let p = 0; p + 4 <= Math.min(rom.length, 0x400000); p += 4) if (r.isPtr(rom.readUInt32LE(p))) literals.add(r.off(rom.readUInt32LE(p)))
  const all = (a: number, n: number, max: number): boolean => {
    if (a + n > rom.length) return false
    for (let i = 0; i < n; i++) if (rom[a + i] > max) return false
    return true
  }
  const distinct = (a: number, n: number): number => new Set(rom.subarray(a, a + n)).size
  const zeros = (a: number, n: number): number => rom.subarray(a, a + n).reduce((s, v) => s + (v === 0 ? 1 : 0), 0)

  // familles de dos : 412 octets, les 25 familles et « aucune »
  const backSet = [...literals].find((a) => all(a, SPECIES, BACK_SETS) && distinct(a, SPECIES) === BACK_SETS + 1)
  if (backSet === undefined) return null
  // plus loin dans le même bloc : les 75 numéros de mouvement, puis les natures (0, 1, 2)
  const natureAt = (a: number): number | undefined =>
    [a + 3 * BACK_SETS, a + 3 * BACK_SETS + 1].find((b) => literals.has(b) && all(b, NATURES, 2) && distinct(b, NATURES) === 3)
  const backIds = [...literals].find((a) => a > backSet && a < backSet + 0x800 && distinct(a, 75) > 20 && natureAt(a) !== undefined)
  if (backIds === undefined) return null
  // entre les deux : la table des mouvements (suite de fonctions)
  let funcs: number[] = []
  for (let p = backSet + SPECIES; p < backIds; p += 4) {
    const run: number[] = []
    for (let q = p; q < backIds; q += 4) {
      const v = rom.readUInt32LE(q)
      if (!r.isPtr(v) || !(v & 1)) break
      run.push(v)
    }
    if (run.length > funcs.length) funcs = run
  }
  if (funcs.length < 100) return null
  // face : mouvement par espèce, puis délai (presque partout nul) juste après
  let ids = -1
  let delay = -1
  for (const a of literals) {
    if (!all(a, SPECIES - 1, funcs.length - 1) || distinct(a, SPECIES - 1) < 40) continue
    const d = [a + SPECIES - 1, a + SPECIES].find((b) => literals.has(b) && zeros(b, SPECIES - 1) > 250 && zeros(b, SPECIES - 1) < SPECIES - 10)
    if (d === undefined) continue
    ids = a
    delay = d
    break
  }
  const anims = findFrameAnims(r)
  const { pics, pals } = findTables(r)
  const size = (s: Seg): number => lzSize(r, rom.readUInt32LE(s.start + 8))
  const twoPoses = pics.find((s) => size(s) === 0x1000)
  const normal = pals[0]
  const shiny = normal && pals.find((s) => s.start === normal.start + normal.len * 8)
  if (ids < 0 || anims < 0 || !twoPoses || pics.length < 2 || !normal || !shiny) return null
  return { funcs, ids, delay, anims, backSet, backIds, natureMod: natureAt(backIds) as number, pics: twoPoses, back: pics[1], pal: normal, shiny }
}

// Suite d'images : images 0 ou 1 avec leur durée, fin ou boucle.
export function readFrames(r: Reader, ptr: number): FrameCmd[] | null {
  if (!r.isPtr(ptr) || ptr & 3) return null
  const out: FrameCmd[] = []
  for (let p = r.off(ptr), k = 0; k < 40 && p + 4 <= r.rom.length; k++, p += 4) {
    const v = r.rom.readUInt32LE(p)
    const type = v & 0xffff
    if (type >= 0xfffd) return out.length ? out : null
    if (type > 1) return null
    out.push({ img: type, duration: (v >>> 16) & 0x3f })
  }
  return null
}

// Table par espèce : chaque case mène à deux suites d'images (repos, entrée).
function findFrameAnims(r: Reader): number {
  const word = (p: number): number => (p + 4 <= r.rom.length ? r.rom.readUInt32LE(p) : 0)
  const entry = (v: number): boolean => r.isPtr(v) && !(v & 3) && readFrames(r, word(r.off(v))) !== null && readFrames(r, word(r.off(v) + 4)) !== null
  for (let p = 0; p + 4 <= r.rom.length; p += 4) {
    let n = 0
    while (entry(word(p + n * 4))) n++
    if (n >= SPECIES) return p
    if (n) p += (n - 1) * 4
  }
  return -1
}
