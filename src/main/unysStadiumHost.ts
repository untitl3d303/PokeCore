// Le tableau des matchs, côté partie : les huit inscrits (tirés pour le tournoi, ou ceux de l'histoire) et le joueur.
import { pwtBoard, PLAYER, PWT, PWT_DRIFTVEIL_FIRST } from '../shared/unysPwt'
import type { BoardData } from '../shared/unysStadiumStage'
import { gen5LineText, readGen5Text } from './nds/gen5/gen5Text'
import { readStadiumBoard, storySeats, type BoardEntrant } from './nds/gen5/gen5StadiumBoard'
import { readUnysCup } from './nds/gen5/unysCup'
import { readUnysPwt } from './nds/gen5/unysPwtData'
import { UNYS_HEROES } from './nds/gen5/unysSheets'
import type { NdsRom } from './nds/ndsRom'
import { loadSave } from './saveStore'
import { sinnohGirl } from './sinnohPlay'

export async function unysBoard(rom: NdsRom, story: boolean, played: number, won: number, results: number, seats: number[]): Promise<BoardData | null> {
  const data = readUnysPwt(rom)
  if (!data) return null
  const save = await loadSave()
  const names = readGen5Text(rom.narc('a/0/0/2')[data.banks.names]).map(gen5LineText)
  let rival = -1
  if (story) {
    const cup = readUnysCup(rom)
    if (!cup) return null
    const others = data.trainers.flatMap((t, i) => (t.joins.includes(PWT_DRIFTVEIL_FIRST) && t.rank === 1 ? [i] : []))
    ;({ seats, results } = storySeats(cup.rounds.map((r) => r.line), others))
    rival = cup.rounds[0].line
  }
  const vars: Record<number, number> = { [PWT.results]: results, [PWT.won]: won }
  seats.forEach((s, i) => (vars[PWT.seats + i] = s))
  const girl = sinnohGirl()
  const entrants: BoardEntrant[] = seats.map((s) => {
    if (s === PLAYER) return { name: save.trainerName, female: girl, look: UNYS_HEROES[girl ? 1 : 0].walk }
    const t = data.trainers[s]
    const name = s === rival ? save.intro?.rivalName ?? names[s] : names[s]
    return { name: name ?? '', female: t?.gender === 1, look: t?.look ?? 0 }
  })
  return readStadiumBoard(rom, entrants, pwtBoard(vars, played))
}
