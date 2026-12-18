import type { SaveData, StoredMon } from '@shared/mon'
import type { PcMonView, PcView } from '@shared/pcStorage'
import type { SortInfo } from '@shared/pcSort'
import { gameDex } from './gameData'
import type { GameNames } from '@shared/names'
import { speciesName } from './frNames'
import { teamMonView } from './teamView'
import { linkLabel } from './soulLink'

function monView(mon: StoredMon, names: GameNames | null, withDetail = true, save?: SaveData): PcMonView {
  const detail = withDetail ? (teamMonView(mon, names) ?? undefined) : undefined
  const link = save ? linkLabel(save, mon) : undefined
  return {
    uid: mon.uid,
    name: mon.egg !== undefined ? 'OEUF' : (mon.nickname ?? speciesName(names, mon.species) ?? mon.species), // l'espèce d'un oeuf reste cachée
    level: mon.level,
    shiny: mon.shiny,
    dex: gameDex.species.get(mon.species).num,
    egg: mon.egg !== undefined ? true : undefined,
    hp: mon.currentHp,
    status: mon.status,
    dead: mon.dead,
    detail: detail && link ? { ...detail, link } : detail
  }
}

export function sortInfo(mon: StoredMon, names: GameNames | null): SortInfo {
  const view = monView(mon, names, false)
  return { dex: view.dex, level: view.level, name: view.name, type: gameDex.species.get(mon.species).types[0] ?? '', shiny: view.shiny, egg: view.egg, dead: view.dead }
}

export function buildPcView(save: SaveData, names: GameNames | null, message?: string): PcView {
  return {
    party: save.party.map((m) => monView(m, names, true, save)),
    boxes: save.pc.boxes.map((box, b) => box.map((m) => (m ? monView(m, names, b === save.pc.current, save) : null))),
    names: save.pc.names,
    current: save.pc.current,
    revivesLeft: save.nuzlocke?.revivesLeft,
    message
  }
}
