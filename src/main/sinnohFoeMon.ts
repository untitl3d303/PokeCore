// Monstre d'un dresseur de Sinnoh : nature, sexe, talent et valeurs individuelles tirés comme la ROM Platine les
// calcule (graine = valeur de la fiche + niveau + espèce + numéro du dresseur, avancée autant de fois que sa classe).
import { FORM_IDS } from '@shared/monLook'
import { gameDex } from './gameData'
import type { NdsSpecies } from './nds/ndsSpecies'
import { STAT_IDS, type StatId, type Stats } from '@shared/mon'

export const NATURES = ['hardy', 'lonely', 'brave', 'adamant', 'naughty', 'bold', 'docile', 'relaxed', 'impish', 'lax', 'timid', 'hasty', 'serious', 'jolly', 'naive', 'modest', 'mild', 'quiet', 'bashful', 'rash', 'calm', 'gentle', 'sassy', 'careful', 'quirky']
export const formSpecies = (num: number, form: number): string | null => FORM_IDS[num]?.[form] ?? null

export interface FoeSeed {
  ivScale: number
  level: number
  species: number
  trainer: number
  cls: number
  female: boolean // classe féminine
  pidGender?: number // HeartGold : octet bas imposé par la fiche
}

/** HeartGold : octet bas de la personnalité selon le sexe (1 mâle, 2 femelle) et le talent (1, 2) imposés. */
export function overridePidGender(base: number, override: number, ratio = 0): number {
  const gender = override & 0xf
  const ability = override >> 4
  const out = gender ? ratio + (gender === 1 ? 2 : -2) : base
  return ability === 1 ? out & ~1 : ability === 2 ? out | 1 : out
}

export function foeRoll(s: FoeSeed): { pid: number; ivs: Stats } {
  let seed = (s.ivScale + s.level + s.species + s.trainer) >>> 0
  const next = (): number => ((seed = (Math.imul(seed, 0x41c64e6d) + 0x6073) >>> 0), seed >>> 16)
  let r = seed
  for (let j = 0; j < s.cls; j++) r = next()
  const pid = (r * 256 + (s.pidGender ?? (s.female ? 120 : 136))) >>> 0
  const iv = Math.floor((s.ivScale * 31) / 255) & 0xff // la ROM garde un octet : Tanguy (fiche à 2500) tire au hasard
  const ivs = {} as Stats
  if (iv < 32) for (const id of STAT_IDS) ivs[id] = iv
  else {
    // au-delà de 31 la ROM tire des IV au hasard, après un identifiant de dresseur qui ne le rend pas Shiny
    let shiny = true
    while (shiny) {
      const lo = next()
      const hi = next()
      shiny = (lo ^ hi ^ (pid & 0xffff) ^ (pid >>> 16)) < 8
    }
    const roll: StatId[][] = [['hp', 'atk', 'def'], ['spe', 'spa', 'spd']]
    for (const stats of roll) {
      const v = next()
      stats.forEach((id, i) => (ivs[id] = (v >> (5 * i)) & 31))
    }
  }
  return { pid, ivs }
}

let abilities: Map<number, string> | null = null

export function foeTraits(pid: number, sp: NdsSpecies): { nature: string; gender: 'M' | 'F' | 'N'; ability: string | undefined } {
  abilities ??= new Map(gameDex.abilities.all().map((a) => [a.num, a.name]))
  const [first, second] = sp.abilities
  const ratio = sp.genderRatio
  const gender = ratio === 255 ? 'N' : ratio === 254 ? 'F' : ratio === 0 ? 'M' : ratio > (pid & 0xff) ? 'F' : 'M'
  return { nature: NATURES[pid % 25], gender, ability: abilities.get(second && pid & 1 ? second : first) }
}
