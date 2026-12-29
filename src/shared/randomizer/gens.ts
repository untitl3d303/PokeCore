// Générations offertes au Random : seulement celles dont les ROM présentes donnent les images.
// ROM GBA : 1 à 3 ; Platine : 1 à 4 ; Blanc 2 ou Noir 2 : 1 à 5 (la meilleure présente compte) ; Blanc 2 et Ultra-Soleil : 1 à 7.
import type { Region } from '../game'
import { tr } from '../lang/tr'
import { SINNOH_PLAYABLE } from '../sinnohGate'
import { DEFAULT_GENS, GEN_ENDS, genOf, type RandomOptions } from './options'

export function genCap(roms: Partial<Record<Region, unknown>>, blackWhite2: boolean, ultraSun = false): number {
  return blackWhite2 ? (ultraSun ? GEN_ENDS.length : 5) : SINNOH_PLAYABLE && roms.sinnoh ? 4 : 3
}

// Générations d'un joueur telles qu'elles circulent dans le salon.
export function ownedGens(cap: number): number[] {
  return GEN_ENDS.map((_, i) => i + 1).filter((g) => g <= cap)
}

// Reçu du réseau : liste d'entiers de 1 à 7, sinon 1 à 3 (ancienne version ou message invalide).
export function cleanOwnedGens(v: unknown): number[] {
  const ok = Array.isArray(v) && v.length > 0 && v.length <= GEN_ENDS.length && v.every((g) => Number.isInteger(g) && g >= 1 && g <= GEN_ENDS.length)
  return ok ? ownedGens(Math.max(...(v as number[]))) : ownedGens(3)
}

// Dernière génération que TOUS ces joueurs peuvent montrer (la dernière pour une liste vide).
export function lobbyGenCap(players: { gens?: unknown }[]): number {
  return Math.min(GEN_ENDS.length, ...players.map((p) => Math.max(...cleanOwnedGens(p.gens))))
}

// Génération la plus haute cochée (0 sans Random). `gens` manque dans une partie d'avant ce choix : valeurs par défaut.
export function highestGen(r: { gens?: number[] } | null | undefined): number {
  return r ? Math.max(0, ...(r.gens ?? DEFAULT_GENS)) : 0
}

// Options rognées aux générations possibles (nouvelle partie seulement) : jamais vide, starters choisis compris.
export function clampRandom(r: RandomOptions, cap: number): RandomOptions {
  const custom = r.starters.custom.map((n, i) => (genOf(n) > cap ? [1, 4, 7][i] : n)) as [number, number, number]
  if (highestGen(r) <= cap && custom.every((n, i) => n === r.starters.custom[i])) return r
  const gens = (r.gens ?? DEFAULT_GENS).filter((g) => g <= cap)
  return { ...r, gens: gens.length > 0 ? gens : [...DEFAULT_GENS], starters: { ...r.starters, custom } }
}

// ROM à ajouter pour une génération (Platine n'est citée que si la version la prend en charge).
export function genRomNeeded(gen: number): string {
  if (gen >= 6) return tr('il faut la ROM Ultra-Soleil (et Blanc 2 ou Noir 2)', 'you need the Ultra Sun ROM (and White 2 or Black 2)')
  if (gen === 4 && SINNOH_PLAYABLE) return tr('il faut la ROM Platine ou Blanc 2', 'you need the Platinum or White 2 ROM')
  return tr('il faut la ROM Blanc 2 ou Noir 2', 'you need the White 2 or Black 2 ROM')
}

// Raison de ne pas jouer une partie dont le Random est figé : des images manquent sur cet ordinateur. null = rien ne manque.
export function genBlock(r: { gens?: number[] } | null | undefined, cap: number): string | null {
  const top = highestGen(r)
  if (top <= cap) return null
  return tr(
    `Cette partie contient des {#Mon} de la génération ${top} : ${genRomNeeded(top)} pour y jouer. Ta sauvegarde n'est pas modifiée.`,
    `This game has generation ${top} {#Mon}: ${genRomNeeded(top)} to play it. Your save is not changed.`
  )
}
