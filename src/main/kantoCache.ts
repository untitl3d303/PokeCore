// Extraction propre à Rouge Feu / Vert Feuille, branchée dans mapCacheBuild.
import { LEAGUE_LIGHT, TELEPORT_CABLE, TELEPORT_HOUSING, TELEPORT_IDS } from '@shared/kantoSpecials'
import type { ScriptIR } from '@shared/scriptIr'
import { extractLeagueLight, isChampionRoom } from './gbaLeagueLight'
import type { Reader } from './gbaMaps'

export function addKantoExtras(r: Reader, header: number, group: number, index: number, script: ScriptIR, metaIds: Set<number>): void {
  const code = Object.values(script.scripts).flat()
  const calls = (id: number): boolean => code.some((ins) => ins[0] === 'special' && ins[1] === id)
  if (calls(TELEPORT_HOUSING) || calls(TELEPORT_CABLE)) for (const id of Object.values(TELEPORT_IDS)) metaIds.add(id)
  if (calls(LEAGUE_LIGHT)) {
    const scripted = code.filter((ins) => ins[0] === 'setmetatile').map((ins) => ({ x: ins[1] as number, y: ins[2] as number, id: (ins[3] as number) & 0x3ff }))
    script.light = extractLeagueLight(r, header, isChampionRoom(r, group, index), scripted) ?? undefined
  }
}
