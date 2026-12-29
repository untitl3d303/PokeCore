// Noms des talents dans la langue des ROM du joueur : ROM DS, ROM du jeu, puis Ultra-Soleil pour le reste.
import type { BattleTexts } from '@shared/battleTexts'
import type { GameNames } from '@shared/names'
import { gameDex } from './gameData'

const AIR_LOCK = 76 // la GBA le range à la case 77 (un talent jamais distribué occupe la 76)

/** `names.abilities` : numéro de talent du simulateur -> nom. `gba` : les textes viennent d'une ROM GBA. */
export function withAbilities(names: GameNames, texts: BattleTexts | null, gba: boolean): GameNames {
  const rom = texts?.abilityNames ?? []
  const out: string[] = []
  const last = Math.max(rom.length, names.dsAbilities?.length ?? 0)
  for (let i = 1; i < last; i++) {
    const name = names.dsAbilities?.[i] || rom[gba && i === AIR_LOCK ? AIR_LOCK + 1 : i]
    if (name) out[i] = name
  }
  return { ...names, abilities: out }
}

export function abilityFr(showdown: string, names: GameNames | null): string {
  const a = gameDex.abilities.get(showdown)
  return (a.exists && names?.abilities?.[a.num]) || a.name || showdown
}
