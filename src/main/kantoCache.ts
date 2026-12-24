// Extraction propre à Rouge Feu / Vert Feuille, branchée dans mapCacheBuild.
import { LEAGUE_LIGHT, TELEPORT_CABLE, TELEPORT_HOUSING, TELEPORT_IDS } from '@shared/kantoSpecials'
import type { ScriptIR } from '@shared/scriptIr'
import { FAN_TRAINER_NAME } from '@shared/kantoFanClub'
import { ELEVATOR_SPECIALS, SS_ANNE_LEAVES, type ElevatorData } from '@shared/kantoScenes'
import { extractAnne, extractElevator, extractFanNames, objectGraphics } from './gbaKantoScenes'
import { extractLeagueLight, isChampionRoom } from './gbaLeagueLight'
import type { Reader } from './gbaMaps'

// l'exécution des fonctions d'étage pour toutes les cartes : une seule fois par ROM
const elevators = new WeakMap<Reader, ElevatorData | null>()
function elevatorOf(r: Reader): ElevatorData | null {
  if (!elevators.has(r)) elevators.set(r, extractElevator(r))
  return elevators.get(r) ?? null
}

export function addKantoExtras(r: Reader, header: number, group: number, index: number, script: ScriptIR, metaIds: Set<number>): void {
  const code = Object.values(script.scripts).flat()
  const calls = (id: number): boolean => code.some((ins) => (ins[0] === 'special' && ins[1] === id) || (ins[0] === 'specialvar' && ins[2] === id))
  if (calls(TELEPORT_HOUSING) || calls(TELEPORT_CABLE)) for (const id of Object.values(TELEPORT_IDS)) metaIds.add(id)
  const elevator = ELEVATOR_SPECIALS.some(calls) ? elevatorOf(r) : null
  if (elevator) {
    script.elevator = elevator
    for (const id of [...elevator.up, ...elevator.down].flat()) metaIds.add(id)
  }
  if (calls(SS_ANNE_LEAVES)) {
    const boat = objectGraphics(r, header, 1) // le bateau = 1er objet de la carte
    script.anne = (boat === null ? null : extractAnne(r, boat)) ?? undefined
  }
  if (calls(FAN_TRAINER_NAME)) script.fanNames = extractFanNames(r)
  if (calls(LEAGUE_LIGHT)) {
    const scripted = code.filter((ins) => ins[0] === 'setmetatile').map((ins) => ({ x: ins[1] as number, y: ins[2] as number, id: (ins[3] as number) & 0x3ff }))
    script.light = extractLeagueLight(r, header, isChampionRoom(r, group, index), scripted) ?? undefined
  }
}
