import type { SaveData, StoredMon } from '@shared/mon'
import type { PcMonView, PcView } from '@shared/pcStorage'
import { gameDex } from './gameData'
import type { GameNames } from '@shared/names'
import { speciesName } from './frNames'
import { teamMonView } from './teamView'

function monView(mon: StoredMon, names: GameNames | null, withDetail = true): PcMonView {
  return {
    uid: mon.uid,
    name: mon.nickname ?? speciesName(names, mon.species) ?? mon.species,
    level: mon.level,
    shiny: mon.shiny,
    dex: gameDex.species.get(mon.species).num,
    hp: mon.currentHp,
    status: mon.status,
    dead: mon.dead,
    detail: withDetail ? (teamMonView(mon, names) ?? undefined) : undefined
  }
}

export function buildPcView(save: SaveData, names: GameNames | null, message?: string): PcView {
  return {
    party: save.party.map((m) => monView(m, names)),
    boxes: save.pc.boxes.map((box, b) => box.map((m) => (m ? monView(m, names, b === save.pc.current) : null))),
    names: save.pc.names,
    current: save.pc.current,
    revivesLeft: save.nuzlocke?.revivesLeft,
    message
  }
}
