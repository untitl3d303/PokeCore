// Nénucrique (étape B7a-2), processus principal : données de la ROM (dames, loterie), numéro de dresseur, monstres de l'équipe et du PC.
import { readFile } from 'fs/promises'
import { join } from 'path'
import type { SpecialResult } from '@shared/daycare'
import { LILYCOVE_API, type LilycoveData } from '@shared/lilycove'
import { NPC_TRAINER_IDS } from '@shared/lilycoveFan'
import type { LilycoveRom } from '@shared/lilycoveLady'
import type { LotteryMon } from '@shared/lilycoveLottery'
import type { StoredMon } from '@shared/mon'
import { cacheDirFor } from './mapCache'
import { activeRom } from './romStore'
import { loadSave, writeSave } from './saveStore'
import { activeReader } from './romSpecials'
import { loadGameNames } from './frNames'
import { extractLilycove } from './gbaLilycove'
import { gameDex } from './gameData'

let memo: { sha1: string; rom: LilycoveRom | null } | null = null

export async function lilycoveRom(): Promise<LilycoveRom | null> {
  const rom = await activeRom()
  const reader = await activeReader()
  const names = await loadGameNames()
  if (!rom || !reader || !names) return null
  if (memo?.sha1 !== rom.sha1) memo = { sha1: rom.sha1, rom: extractLilycove(reader, names) }
  return memo.rom
}

// Numéro de dresseur d'un monstre : celui du joueur pour ses monstres, un numéro stable tiré du dresseur d'origine pour les autres
const hash16 = (s: string): number => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) & 0xffff, 7)

export function lotteryMon(m: StoredMon, trainerId: number, trainerName: string, name: (m: StoredMon) => string): LotteryMon {
  return { ot: m.originTrainer === trainerName && !m.tradedIn ? trainerId : hash16(m.originTrainer + m.originGame), egg: m.egg !== undefined, name: name(m) }
}

export async function lilycoveData(): Promise<LilycoveData | null> {
  const rom = await lilycoveRom()
  const names = await loadGameNames()
  if (!rom || !names) return null
  const save = await loadSave()
  if (save.trainerId === undefined) {
    save.trainerId = Math.floor(Math.random() * 65536)
    await writeSave(save)
  }
  const nameOf = (m: StoredMon): string => m.nickname || (names.species[gameDex.species.get(m.species).num] ?? m.species)
  const mon = (m: StoredMon): LotteryMon => lotteryMon(m, save.trainerId!, save.trainerName, nameOf)
  let trainers: { id: number; name: string }[] = []
  try {
    const r = await activeRom()
    if (r) trainers = JSON.parse(await readFile(join(cacheDirFor(r.sha1), 'trainers.json'), 'utf-8')) as { id: number; name: string }[]
  } catch {
    // pas de table de dresseurs : les membres sans nom de joueur n'ont pas de nom de champion
  }
  return {
    rom,
    trainerId: save.trainerId,
    hours: Math.floor((save.playSeconds ?? 0) / 3600),
    party: save.party.map(mon),
    pc: save.pc.boxes.flat().filter((m): m is StoredMon => !!m).map(mon),
    fanNames: NPC_TRAINER_IDS.map((id) => trainers.find((t) => t.id === id)?.name ?? ''),
    items: names.items ?? []
  }
}

export async function lilycoveMain(id: number): Promise<SpecialResult | null> {
  if (id !== LILYCOVE_API) return null
  const d = await lilycoveData()
  return d ? { result: 1, str: { 0: JSON.stringify(d) } } : { result: 0 }
}
