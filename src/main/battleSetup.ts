import type { Battle } from '@pkmn/sim'
import type { PartyResult, StatusId } from '@shared/battle'
import type { StoredMon } from '@shared/mon'
import { maxPpOf } from '@shared/itemUse'
import { showdownItem } from '@shared/heldItems'
import { gameDex } from './gameData'
import { isMegaKey } from '@shared/mega'
import { megaOn } from './megaState'

// Le nom donné au simulateur est l'identifiant unique du monstre : on le retrouve sans ambiguïté.
export function toSet(p: StoredMon) {
  return {
    name: p.uid,
    species: p.species,
    item: isMegaKey(p.heldItem) && !megaOn() ? '' : showdownItem(p.heldItem), // Méga coupées : la gemme est sans effet ; objets de la ROM -> objets du simulateur (src/shared/heldItems.ts)
    ability: p.ability,
    moves: p.moves,
    nature: p.nature,
    gender: p.gender === 'N' ? '' : p.gender,
    evs: p.evs,
    ivs: p.ivs,
    level: p.level,
    shiny: p.shiny
  }
}

// Le premier monstre en état de se battre passe en tête de l'équipe (c'est lui qui entre en premier).
export function orderParty(party: StoredMon[]): StoredMon[] {
  const i = party.findIndex((p) => p.currentHp > 0)
  if (i <= 0) return [...party]
  return [party[i], ...party.slice(0, i), ...party.slice(i + 1)]
}

// Combien de monstres peuvent encore se battre, lu sur l'équipe elle-même. Le simulateur remet son compte à la taille de
// l'équipe au départ, K.O. compris, et un Rappel ne le remonte pas : une défaite ne finissait alors qu'au tour 1000.
// Un compte mis à 0 (abandon, dernier K.O.) reste à 0.
function countLeft(battle: Battle, sideIndex: number): void {
  const side = battle.sides[sideIndex]
  let lost = false
  Object.defineProperty(side, 'pokemonLeft', {
    get: () => (lost ? 0 : side.pokemon.filter((m) => !m.fainted).length),
    set: (n: number) => void (lost ||= n === 0),
    enumerable: true,
    configurable: true
  })
}

// Applique PV, statut et PP sauvegardés aux monstres du simulateur, avant le début du combat.
export function restoreSide(battle: Battle, sideIndex: number, party: StoredMon[], dex: typeof gameDex = gameDex): void {
  const side = battle.sides[sideIndex]
  party.forEach((p, i) => {
    const mon = side.pokemon[i]
    if (!mon) return
    mon.hp = Math.max(0, Math.min(p.currentHp, mon.maxhp))
    if (mon.hp === 0) mon.fainted = true
    if (p.status && mon.hp > 0) {
      const extra =
        p.status === 'slp' ? { time: 2, startTime: 2 } : p.status === 'tox' ? { stage: 1 } : {}
      Object.assign(mon, { status: p.status, statusState: { id: p.status, target: mon, ...extra } })
    }
    // PP max comme dans la ROM : PP de base + 1/5 par PP Plus (Showdown suppose 3 PP Plus d'office)
    mon.moveSlots.forEach((slot, j) => {
      const base = dex.moves.get(slot.id).pp
      slot.maxpp = maxPpOf(base, p.ppUps?.[j] ?? 0)
      slot.pp = Math.max(0, Math.min(p.pp?.[j] ?? slot.maxpp, slot.maxpp))
    })
  })
  countLeft(battle, sideIndex)
}

// État final des monstres du joueur, à écrire dans la sauvegarde.
export function collectSide(battle: Battle, sideIndex: number): PartyResult[] {
  return battle.sides[sideIndex].pokemon.map((mon) => ({
    uid: mon.name,
    hp: mon.fainted ? 0 : mon.hp,
    status: mon.hp > 0 && mon.status ? (String(mon.status) as StatusId) : undefined,
    pp: mon.moveSlots.map((s) => s.pp)
  }))
}
