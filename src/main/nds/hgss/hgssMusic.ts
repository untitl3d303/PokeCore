// Tables des musiques de combat et de rencontre de HeartGold, trouvées par leur forme dans le code principal
// (aucune adresse en dur). Différences avec Platine : la rencontre est une suite de triplets
// (classe de dresseur, séquence, séquence) et les noms commencent par SEQ_GS_.
// Les numéros de zone, eux, sont lus par `readZoneHeaders` comme dans Platine.
import type { NdsRom } from '../ndsRom'
import { readMainCode } from './hgssRom'

export interface HgssMusicTables {
  /** classe de dresseur -> les deux séquences « rencontre » du triplet (égales dans les cas observés ou non) */
  eyes: Map<number, [number, number]>
  /** Table des combats, dans son ordre : clé (effet d'entrée, 0xffff : sans) et séquence. L'indice est le « rang ». */
  battle: { key: number; seq: number }[]
  /** classe de dresseur -> rang dans la table des combats */
  classes: Map<number, number>
  /** espèce sauvage à part -> rang dans la table des combats */
  species: Map<number, number>
  /** Musique d'une zone tant qu'un drapeau de l'histoire est posé. */
  story: { zone: number; flag: number; seq: number }[]
}

/** Tables « classe -> rang » et « espèce -> rang » : des u16 (valeur sur 10 bits, rang sur 6 bits). */
const CLASS_COUNT = 32
const SPECIES_COUNT = 11

function findRanks(code: Buffer, count: number, starts: (value: (i: number) => number, rank: (i: number) => number) => boolean): Map<number, number> {
  const found: Map<number, number>[] = []
  for (let o = 0; o + count * 2 <= code.length; o += 2) {
    const value = (i: number): number => code.readUInt16LE(o + i * 2) & 0x3ff
    const rank = (i: number): number => code.readUInt16LE(o + i * 2) >> 10
    if (!starts(value, rank)) continue
    const map = new Map<number, number>()
    for (let i = count - 1; i >= 0; i--) map.set(value(i), rank(i))
    found.push(map)
  }
  if (found.length !== 1) throw new Error(`table des rangs de combat : ${found.length} candidates au lieu d'une`)
  return found[0]
}

/** Classes : les 22 premières ont les rangs 0 à 21 dans l'ordre (Champions, Conseil 4, Maître, rival). */
const findClasses = (code: Buffer): Map<number, number> =>
  findRanks(code, CLASS_COUNT, (value, rank) => {
    for (let i = 0; i < 22; i++) if (rank(i) !== i || value(i) === 0 || value(i) >= 160) return false
    return true
  })

/** Espèces : la table commence par les trois bêtes errantes (243 à 245), à des rangs qui se suivent. */
const findSpecies = (code: Buffer): Map<number, number> =>
  findRanks(code, SPECIES_COUNT, (value, rank) => value(0) === 243 && value(1) === 244 && value(2) === 245 && rank(1) === rank(0) + 1 && rank(2) === rank(0) + 2)

/** Plus longue suite d'enregistrements de `size` octets acceptés ; rend leurs positions. */
function longestRun(code: Buffer, size: number, ok: (o: number) => boolean): number[] {
  let best: number[] = []
  for (let off = 0; off < size; off += 2) {
    let run: number[] = []
    for (let o = off; o + size <= code.length; o += size) {
      if (ok(o)) run.push(o)
      else run = []
      if (run.length > best.length) best = run.slice()
    }
  }
  return best
}

export function findHgssMusicTables(code: Buffer, names: readonly string[]): HgssMusicTables {
  const u = (o: number): number => code.readUInt16LE(o)
  const is = (re: RegExp) => (seq: number): boolean => re.test(names[seq] ?? '')
  const eye = is(/^SEQ_GS_EYE/)
  const vs = is(/^SEQ_GS_(VS|BA)_/)
  const eyes = longestRun(code, 6, (o) => u(o) < 256 && eye(u(o + 2)) && eye(u(o + 4)))
  if (eyes.length < 40) throw new Error('table des musiques de rencontre introuvable')
  const battle = longestRun(code, 4, (o) => (u(o) < 256 || u(o) === 0xffff) && vs(u(o + 2)))
  // En tête : les huit Champions d'une région avec la même musique, puis les huit de l'autre avec une autre.
  const head = battle.slice(0, 16).map((o) => u(o + 2))
  if (head.length < 16 || new Set(head.slice(0, 8)).size !== 1 || new Set(head.slice(8)).size !== 1 || head[0] === head[8])
    throw new Error('table des musiques de combat introuvable')
  return {
    eyes: new Map(eyes.map((o) => [u(o), [u(o + 2), u(o + 4)]])),
    battle: battle.map((o) => ({ key: u(o), seq: u(o + 2) })),
    classes: findClasses(code),
    species: findSpecies(code),
    // triplets (zone, drapeau de l'histoire, séquence)
    story: longestRun(code, 6, (o) => u(o) < 600 && u(o + 2) >= 0x900 && u(o + 2) < 0xb00 && is(/^SEQ_GS_/)(u(o + 4))).map((o) => ({
      zone: u(o), flag: u(o + 2), seq: u(o + 4)
    }))
  }
}

export const readHgssMusicTables = (rom: NdsRom, names: readonly string[]): HgssMusicTables => findHgssMusicTables(readMainCode(rom), names)
