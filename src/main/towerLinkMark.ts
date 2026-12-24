// Empreinte courte de l'état d'un combat, vue du simulateur : tour, puis pour chaque monstre PV, statut et place en jeu.
import type { Battle } from '@pkmn/sim'

export function linkFingerprint(battle: Battle): number {
  let text = String(battle.turn)
  for (const side of battle.sides) for (const m of side.pokemon) text += `|${m.name}:${m.hp}:${m.status}:${m.isActive ? 1 : 0}${m.fainted ? 1 : 0}`
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return h >>> 0
}
