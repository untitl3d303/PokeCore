// Musiques de combat lues dans le code de la ROM (émulateur Thumb), pour chaque dresseur, sans numéro de chanson en dur.
// - combat (GetBattleBGM) et victoire (HandleEndTurn_BattleWon) : fonctions qui lisent gTrainers[gTrainerBattleOpponent_A]
//   et gBattleTypeFlags. On essaie les fonctions dont le pool cite la table des dresseurs, avec deux mots EWRAM de leur pool
//   pris pour ces deux variables (drapeau 8 = BATTLE_TYPE_TRAINER) : GetBattleBGM rend la chanson (sauvage si drapeaux à 0),
//   la victoire la passe au dernier appel (PlayBGM). Vérifié : Rouge Feu FR 0x8043EAC / 0x80155E0, Émeraude FR 0x806E42C / 0x803D8C0.
// - victoire sauvage : PlayBGM(constante) juste après BattleStopLowHpSound (1er appel de la victoire) ailleurs que dans la
//   victoire dresseur (Cmd_getexp ; Rouge Feu : 311 x3, Émeraude : 353).
// - rencontre : special 56 PlayTrainerEncounterMusic, son 1er appel (GetTrainerEncounterMusicId) remplacé par chaque numéro.
// - capture : texte « ... attrapé ! » du combat : {WAIT_SE} (FC 0A) puis {PLAY_BGM n} (FC 0B n).
import { Cpu, Memory } from '@shared/thumb'
import { functionStart, romLiterals } from '@shared/romScan'
import type { Reader } from './gbaMaps'
import { specialFunc } from './romSpecialScan'
import { findTrainerTable, TRAINER_SIZE, type TrainerData } from './gbaTrainers'

export interface BattleMusic {
  wild: number
  victoryWild: number | null
  battle: number[] // par numéro de dresseur
  victory: number[] // par numéro de dresseur
  encounter: number[] // par numéro de musique de rencontre (octet 2 de la fiche & 0x7F)
  caught: number | null
  kyogreGroudon?: number // combat contre Kyogre / Groudon (GetBattleBGM, drapeau 1<<12)
  regi?: number // combat contre un Regi (drapeau 1<<14)
}

const BASE = 0x08000000
const TRAINER_FLAG = 8
const KYOGRE_GROUDON_FLAG = 1 << 12 // BATTLE_TYPE_KYOGRE_GROUDON
const REGI_FLAG = 1 << 14 // BATTLE_TYPE_REGI
const STEPS = 3000
const MAX_SONG = 1000
const ENCOUNTER_PLAY_TRAINER = 56 // PlayTrainerEncounterMusic

type Run = (id: number) => number

function blAt(rom: Uint8Array, o: number): number | null {
  const h = rom[o] | (rom[o + 1] << 8)
  const l = rom[o + 2] | (rom[o + 3] << 8)
  if ((h & 0xf800) !== 0xf000 || (l & 0xf800) !== 0xf800) return null
  return BASE + o + 4 + (((h & 0x7ff) << 21) >> 9) + ((l & 0x7ff) << 1)
}

function makeRun(rom: Uint8Array, fn: number, a: number, b: number, mode: 'ret' | 'last', calls?: number[]): (flags: number, id: number) => number {
  return (flags, id) => {
    const mem = new Memory(rom)
    mem.w32(a, flags)
    mem.w16(b, id)
    const cpu = new Cpu(mem)
    let last = -1
    if (mode === 'last')
      cpu.hook = (addr, c) => {
        if (addr === fn) return false
        last = c.r[0] & 0xffff
        calls?.push(addr)
        return true
      }
    try {
      const ret = cpu.call(fn | 1, [], STEPS) & 0xffff
      return mode === 'ret' ? ret : last
    } catch {
      return -1
    }
  }
}

const isSong = (n: number): boolean => n > 0 && n < MAX_SONG

function findMusicFns(r: Reader, trainers: TrainerData[]): { bgm: Run; flags: (f: number) => number; wild: number; win: Run; winCalls: number[] } | null {
  const rom = r.rom
  const table = findTrainerTable(r)
  if (!table) return null
  const base = table.start - (trainers.length - table.count) * TRAINER_SIZE
  const byCls = new Map<number, number>()
  for (const t of trainers) if (t.cls && !byCls.has(t.cls)) byCls.set(t.cls, t.id)
  const ids = [...byCls.values()]
  if (ids.length < 3) return null
  const fns = new Set<number>()
  for (let at = 0; at + 4 <= rom.length; at += 4) {
    if (r.u32(at) !== BASE + base) continue
    const s = functionStart(rom, BASE + at - 2, 0x300)
    if (s !== null) fns.add(s & ~1)
  }
  let bgm: { run: Run; flags: (f: number) => number; wild: number } | null = null
  let win: { run: Run; calls: number[] } | null = null
  for (const fn of fns) {
    if (bgm && win) break
    const ew = romLiterals(rom, fn, 200).filter((v) => v >>> 24 === 2)
    const zero = makeRun(rom, fn, ew[0] ?? 0x2000000, ew[1] ?? 0x2000002, 'ret')(0, 0)
    for (const a of ew)
      for (const b of ew) {
        if (a === b) continue
        if (!bgm && isSong(zero)) {
          const run = makeRun(rom, fn, a, b, 'ret')
          const probe = [ids[0], ids[ids.length - 1]].map((id) => run(TRAINER_FLAG, id))
          if (probe.every(isSong) && !probe.includes(zero)) {
            const all = new Set(ids.map((id) => run(TRAINER_FLAG, id)))
            if (all.size >= 2 && all.size <= 16 && [...all].every(isSong) && !all.has(zero)) bgm = { run: (id) => run(TRAINER_FLAG, id), flags: (f) => run(f, 0), wild: zero }
          }
        }
        if (!win) {
          const run = makeRun(rom, fn, a, b, 'last')
          const probe = [ids[0], ids[ids.length - 1]].map((id) => run(TRAINER_FLAG, id))
          if (probe.every((x) => x >= 0x100 && x < MAX_SONG)) {
            const all = new Set(ids.map((id) => run(TRAINER_FLAG, id)))
            if (all.size >= 2 && all.size <= 8 && [...all].every((x) => x >= 0x100 && x < MAX_SONG)) {
              const calls: number[] = []
              makeRun(rom, fn, a, b, 'last', calls)(TRAINER_FLAG, ids[0])
              win = { run: (id) => run(TRAINER_FLAG, id), calls }
            }
          }
        }
      }
  }
  return bgm && win ? { bgm: bgm.run, flags: bgm.flags, wild: bgm.wild, win: win.run, winCalls: win.calls } : null
}

// PlayBGM(constante) juste après BattleStopLowHpSound ; la chanson la plus fréquente hors victoires dresseur.
function findWildVictory(rom: Uint8Array, stop: number, play: number, trainerWins: Set<number>): number | null {
  const count = new Map<number, number>()
  for (let o = 0; o + 24 < rom.length; o += 2) {
    if (blAt(rom, o) !== stop) continue
    for (let k = 4; k <= 16; k += 2) {
      if (blAt(rom, o + k) !== play) continue
      const start = BASE + o + 4
      const cpu = new Cpu(new Memory(rom))
      let song = -1
      cpu.hook = (addr, c) => {
        if (addr === start) return false
        if (addr === play) {
          song = c.r[0] & 0xffff
          throw new Error('PlayBGM')
        }
        return true
      }
      try {
        cpu.call(start | 1, [], 50)
      } catch {
        // arrêt voulu à PlayBGM
      }
      if (isSong(song) && !trainerWins.has(song)) count.set(song, (count.get(song) ?? 0) + 1)
      break
    }
  }
  const best = [...count].sort((x, y) => y[1] - x[1])[0]
  return best ? best[0] : null
}

function findEncounter(r: Reader): number[] {
  const f = specialFunc(r, ENCOUNTER_PLAY_TRAINER)
  if (f === null) return []
  const out: number[] = []
  for (let m = 0; m < 16; m++) {
    const cpu = new Cpu(new Memory(r.rom))
    let n = 0
    let last = -1
    cpu.hook = (addr, c) => {
      if (addr === f + BASE) return false
      if (n++ === 0) c.r[0] = m // GetTrainerEncounterMusicId
      else last = c.r[0] & 0xffff // PlayNewMapMusic
      return true
    }
    try {
      cpu.call((f + BASE) | 1, [], STEPS)
    } catch {
      last = -1
    }
    out.push(last)
  }
  return out
}

function findCaught(rom: Uint8Array): number | null {
  const pat = Buffer.from([0xfc, 0x0a, 0xfc, 0x0b])
  const buf = Buffer.from(rom.buffer, rom.byteOffset, rom.byteLength)
  for (let i = buf.indexOf(pat); i >= 0; i = buf.indexOf(pat, i + 1)) {
    const n = buf.readUInt16LE(i + 4)
    if (isSong(n) && (buf[i + 6] === 0xfb || buf[i + 6] === 0xfc || buf[i + 6] === 0xff)) return n
  }
  return null
}

export function extractBattleMusic(r: Reader, trainers: TrainerData[]): BattleMusic | null {
  const fns = findMusicFns(r, trainers)
  if (!fns) return null
  const battle = trainers.map((t) => (t.cls ? fns.bgm(t.id) : -1))
  const victory = trainers.map((t) => (t.cls ? fns.win(t.id) : -1))
  const stop = fns.winCalls[0]
  const play = fns.winCalls[fns.winCalls.length - 1]
  const wins = new Set(victory.filter(isSong))
  const victoryWild = stop !== undefined && play !== undefined && stop !== play ? findWildVictory(r.rom, stop, play, wins) : null
  const legend = (flag: number): number | undefined => {
    const n = fns.flags(flag)
    return isSong(n) && n !== fns.wild ? n : undefined
  }
  return { wild: fns.wild, victoryWild, kyogreGroudon: legend(KYOGRE_GROUDON_FLAG), regi: legend(REGI_FLAG), battle, victory, encounter: findEncounter(r), caught: findCaught(r.rom) }
}
