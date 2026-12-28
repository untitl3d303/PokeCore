// Records de la Zone de Combat : les lignes du panneau, avec les phrases de la ROM et les séries de la partie.
import { RECORD_BUILDINGS, RECORD_LETTERS, type DsRecordsAsk } from '@shared/sinnohRecords'
import { dsStreak, type DsFrontierMode } from '@shared/sinnohFrontier'
import { dsFill } from '@shared/sinnohFrontierFlow'
import type { SaveData } from '@shared/mon'
import { gameDex } from './gameData'
import { loadGameNames } from './frNames'
import { TEXT_ARCHIVE } from './nds/gen4/gen4Names'
import { engineText } from './nds/gen4/gen4ScriptText'
import { readGen4Text } from './nds/gen4/gen4Text'
import type { NdsRom } from './nds/ndsRom'
import { loadSave } from './saveStore'
import { platinumRom } from './sinnohData'

const short = (s: string | undefined): boolean => !!s && s.trim().length > 0 && s.length < 40
// 44 phrases à Platine, 101 à HeartGold : après la 30e, HeartGold en a douze de plus
const isRecords = (b: string[]): boolean => (b.length === 44 || b.length === 101) && [1, 2, 3, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30].every((i) => short(b[i])) && !!b[b.length === 44 ? 38 : 50]?.includes('{135:')

const cache = new WeakMap<NdsRom, { t: string[]; off: number }>()

export function recordTexts(rom: NdsRom): { t: string[]; off: number } {
  let got = cache.get(rom)
  if (got) return got
  const found = rom.narc(TEXT_ARCHIVE).map(readGen4Text).filter(isRecords)
  if (found.length !== 1) throw new Error(`Records : banque de texte introuvable (${found.length})`)
  got = { t: found[0].map(engineText), off: found[0].length === 44 ? 0 : 12 }
  cache.set(rom, got)
  return got
}

const MODES: DsFrontierMode[] = ['single', 'double', 'multi']

const speciesName = async (num: number): Promise<string> =>
  (await loadGameNames())?.species[num] ?? gameDex.species.all().find((s) => s.num === num && !s.forme)?.name ?? '?'

async function view(save: SaveData, texts: { t: string[]; off: number }, modeAt: number, facility: number, species: number): Promise<string[]> {
  const building = RECORD_BUILDINGS[facility]
  const mode = MODES[modeAt]
  if (!building || !mode) return []
  const { t, off } = texts
  const order = ['tower', 'factory', 'castle', 'hall', 'arcade']
  const head = `${t[21 + order.indexOf(building)]}\n${t[26 + modeAt]}`
  const running = save.dsFrontier?.run?.building === building && save.dsFrontier.run.mode === mode
  const wins = (n: number): string => dsFill(t[38 + off], n)
  const when = (current: number): string => t[running || current > 0 ? 30 : 29]
  const lines = [head]
  if (building === 'hall') {
    const last = save.dsFrontier?.hall?.species
    const current = mode === 'single' && last === species ? dsStreak(save, 'hall', mode).current : 0
    const best = mode === 'single' ? (save.dsFrontier?.hallRecords?.[species] ?? 0) : 0
    lines.push(dsFill(t[39 + off], await speciesName(species)), `${when(current)}\n${wins(current)}`, `${t[31 + off]}\n${wins(best)}`)
    return lines
  }
  for (const open of building === 'factory' ? [false, true] : [false]) {
    const s = dsStreak(save, building, mode, open)
    const level = building === 'factory' ? `${t[(open ? 35 : 34) + off]} ` : ''
    const extra = (cp: number | null): string => (cp === null ? '' : `   ${dsFill(t[41 + off], cp)}`)
    const castle = building === 'castle' ? save.dsFrontier?.[mode === 'double' ? 'castleDouble' : 'castle'] : null
    const trades = building === 'factory' ? `   ${t[36 + off]} : ${s.trades ?? 0}` : ''
    lines.push(`${level}${when(s.current)}${trades}\n${wins(s.current)}${extra(castle ? castle.cp : null)}`)
    lines.push(`${level}${t[31 + off]}\n${wins(s.record)}${extra(castle ? (castle.best ?? 0) : null)}`)
  }
  return lines
}

export async function dsRecordsCall(req: DsRecordsAsk): Promise<unknown> {
  const rom = await platinumRom()
  if (!rom) return null
  const save = await loadSave()
  if (req.op === 'recordsview') return view(save, recordTexts(rom), req.mode, req.facility, req.species)
  const letters = RECORD_LETTERS[req.letters] ?? ''
  const nums = Object.keys(save.dsFrontier?.hallRecords ?? {}).map(Number)
  const all = await Promise.all(nums.map(async (num) => ({ num, name: await speciesName(num) })))
  return all.filter((m) => req.letters < 0 || letters.includes(m.name.normalize('NFD')[0]?.toUpperCase() ?? ' ')).sort((a, b) => a.name.localeCompare(b.name))
}

export const isRecordsAsk = (req: { op: string }): req is DsRecordsAsk => req.op.startsWith('records')
