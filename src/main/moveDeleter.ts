// Marchand d'oubli (Nénucrique) : specials qui lisent / changent les attaques du monstre choisi (VAR_0x8004 = place,
// VAR_0x8005 = attaque). Le script, les textes et le choix du monstre viennent de la ROM.
import type { SpecialResult } from '@shared/daycare'
import { DELETER_BUFFER, DELETER_CHOOSE, DELETER_COUNT, DELETER_FORGET, DELETER_LAST_SURF, DELETER_SPECIALS, isLastSurf, KANTO_DELETER_CHOOSE, MAX_MON_MOVES } from '@shared/moveDeleter'
import { gameDex } from './gameData'
import { loadGameNames, speciesName } from './frNames'
import { loadSave, writeSave } from './saveStore'

const VAR_RESULT = 0x800d

export async function deleterSpecial(id: number, slot: number, move: number): Promise<SpecialResult | null> {
  if (!DELETER_SPECIALS.includes(id) && id !== KANTO_DELETER_CHOOSE) return null
  const save = await loadSave()
  const mon = save.party[slot]
  if (!mon) return { result: 0, vars: { [VAR_RESULT]: 0, 0x8005: MAX_MON_MOVES } }
  const names = await loadGameNames()
  const label = (m: string): string => names?.moves[gameDex.moves.get(m).num] || gameDex.moves.get(m).name
  switch (id) {
    case KANTO_DELETER_CHOOSE:
    case DELETER_CHOOSE: // liste des attaques ; annulé = 4 (le script redemande le monstre)
      return { result: 0, menu: { options: mon.moves.map(label), values: mon.moves.map((_, i) => i), cancel: MAX_MON_MOVES, target: 0x8005 } }
    case DELETER_COUNT:
      return { result: mon.moves.length, vars: { [VAR_RESULT]: mon.moves.length } }
    case DELETER_BUFFER:
      return { result: 0, str: { 0: mon.nickname || speciesName(names, mon.species) || mon.species, 1: mon.moves[move] ? label(mon.moves[move]) : '' } }
    case DELETER_LAST_SURF: {
      const last = isLastSurf(save.party, slot, move) ? 1 : 0
      return { result: last, vars: { [VAR_RESULT]: last } }
    }
    case DELETER_FORGET:
      if (move >= 0 && move < mon.moves.length) {
        mon.moves.splice(move, 1) // les suivantes remontent, PP et PP max avec elles
        mon.pp?.splice(move, 1)
        mon.ppUps?.splice(move, 1)
        await writeSave(save)
      }
      return { result: 0 }
  }
  return null
}
