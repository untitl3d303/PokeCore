// Scripts d'animation de combat de la ROM DS, lus à la demande : attaques (a/0/6/5, numéro = attaque)
// et effets généraux (a/0/6/6, numéros à partir de FIRST_EFFECT : statuts, stats, balles...).
import { FIRST_EFFECT } from '@shared/dsEffect/commands'
import type { VmFiles } from '@shared/dsEffect/vm'
import { Dex } from '@pkmn/dex'
import { collectBundle, dsMoveTarget, type DsAnimBundle, type DsAnimRequest } from '@shared/dsEffect/bundle'
import { NONE, TARGET } from '@shared/dsEffect/vmPlace'
import { LAST_GEN } from '../gameData'
import { dsEffectBg, dsPalAnimColors } from './dsEffectBg'
import { openDsSes, type DsSes } from './dsSe'
import { unpacked, type NdsRom } from './ndsRom'

const MOVES = 'a/0/6/5'
const EFFECTS = 'a/0/6/6'

/** Fichier brut du script n (attaque ou effet), ou null s'il n'existe pas. */
export function dsEffectFile(rom: NdsRom, n: number): Buffer | null {
  const list = n < FIRST_EFFECT ? rom.narc(MOVES) : rom.narc(EFFECTS)
  const i = n < FIRST_EFFECT ? n : n - FIRST_EFFECT
  const b = list[i]
  return b && b.length >= 8 ? b : null
}

/** Fichier de particules n (a/0/0/6, numéro donné par les scripts), ou null. */
export function dsParticleFile(rom: NdsRom, n: number): Buffer | null {
  const b = rom.narc('a/0/0/6')[n]
  return b && b.length >= 0x20 ? b : null
}

/** Nombre de scripts : [attaques, effets]. */
export const dsEffectCounts = (rom: NdsRom): [number, number] => [rom.narc(MOVES).length, rom.narc(EFFECTS).length]

/** Fichiers dont la machine d'effets a besoin (scripts, particules, animations de palette a/2/3/1). */
export function dsVmFiles(rom: NdsRom): VmFiles {
  return {
    script: (n) => dsEffectFile(rom, n),
    particles: (n) => dsParticleFile(rom, n),
    palAnim: (n) => {
      const b = rom.narc('a/2/3/1')[n]
      return b ? unpacked(b) : null
    }
  }
}

const SPREAD = new Set<number>([TARGET.allAdjacent, TARGET.adjacentFoes, TARGET.all, TARGET.field, TARGET.foeSide, TARGET.userSide, TARGET.userParty])
let targets: Map<number, string> | null = null
function showdownTarget(move: number): string | undefined {
  targets ??= new Map(Dex.forGen(Math.min(5, LAST_GEN)).moves.all().map((m) => [m.num, m.target]))
  return targets.get(move)
}

/** Fichiers de l'animation d'une attaque (relevés en la jouant une fois), ou null. */
const seOf = new WeakMap<NdsRom, DsSes | null>()

export function dsMoveAnim(rom: NdsRom, r: DsAnimRequest): DsAnimBundle | null {
  if (!Number.isInteger(r.move) || r.move < 1 || r.move >= FIRST_EFFECT + dsEffectCounts(rom)[1]) return null
  // effet général (statut, stats...) : joué sur un monstre, défenseur NONE sauf Vampigraine (graine -> lanceur)
  const effect = r.move >= FIRST_EFFECT
  const moveTarget = effect ? 0 : dsMoveTarget(showdownTarget(r.move))
  const spread = SPREAD.has(moveTarget)
  return collectBundle(dsVmFiles(rom), r.move, {
    style: r.shape === 'triple' ? 2 : r.shape === 'rotation' ? 3 : r.doubles ? 1 : 0, present: r.present, attacker: r.attacker, defender: !effect && r.doubles && spread ? NONE : r.defender,
    moveTarget, critical: r.critical
  }, {
    bg: (n) => dsEffectBg(rom, n), palColors: (n) => dsPalAnimColors(rom, n),
    se: (id) => {
      if (!seOf.has(rom)) seOf.set(rom, openDsSes(rom))
      return seOf.get(rom)?.se(id) ?? null
    }
  })
}
