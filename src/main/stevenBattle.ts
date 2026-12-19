// Combat multi avec Pierre (Centre spatial d'Algatia) : choix des 3 monstres, équipe de Pierre lue dans la ROM (gbaSteven.ts).
// Ni l'équipe du joueur ni ses PV ne changent : comme le jeu (SavePlayerParty / LoadPlayerParty), tout est restauré après le combat.
import { readFile } from 'fs/promises'
import { join } from 'path'
import { expForLevel } from '@shared/exp'
import type { StoredMon } from '@shared/mon'
import type { SpecialResult } from '@shared/daycare'
import { EM_CHOOSE_HALF, EM_REDUCE_PARTY, SPECIAL_BATTLE_STEVEN, STEVEN_PARTY } from '@shared/stevenBattle'
import { computeStats } from './dex'
import { GEN3_NATURES } from './daycare'
import { gameDex } from './gameData'
import { createReader } from './gbaMaps'
import { extractSteven, type StevenMon } from './gbaSteven'
import { cacheDirFor } from './mapCache'
import { activeRom, activeRomPath } from './romStore'
import { loadSave } from './saveStore'
import { speciesId } from './trainerBattle'

let selection: number[] | null = null // places de l'équipe choisies, dans l'ordre
let pending = false // le prochain combat de dresseur (Max + Kelvin) est le combat multi

export const stevenPending = (): boolean => pending
export const stevenDone = (): void => {
  pending = false
}
export const stevenSelection = (): number[] | null => selection

const canFight = (m: StoredMon): boolean => m.currentHp > 0 && m.egg === undefined

// Specials du combat : v = VAR_0x8004..8006 ; pour ChooseHalfPartyForBattle l'hôte envoie les places choisies + 1.
export async function stevenSpecial(id: number, v: [number, number, number]): Promise<SpecialResult> {
  const out: SpecialResult = { result: 0, vars: {} }
  if (id === EM_CHOOSE_HALF) {
    const save = await loadSave()
    const size = Math.min(STEVEN_PARTY, save.party.filter(canFight).length)
    if (v[0] === 0) {
      out.result = size // appel de l'hôte : combien de monstres choisir (0 = impossible)
      return out
    }
    const picks = v.map((x) => x - 1).filter((x) => x >= 0)
    const ok = picks.length === size && new Set(picks).size === size && picks.every((i) => save.party[i] && canFight(save.party[i]))
    selection = ok ? picks : null
    out.result = ok ? 1 : 0
    return out
  }
  if (id === EM_REDUCE_PARTY) return out // le choix reste dans selection
  return out
}
export const isStevenBattle = (v4: number): boolean => v4 === SPECIAL_BATTLE_STEVEN
export function stevenStart(): boolean {
  pending = !!selection
  return pending
}

export interface StevenPartner {
  name: string
  mons: StoredMon[]
}
let cache: { sha1: string; p: StevenPartner } | null = null
let moveIds: Map<number, string> | null = null

// Pierre et ses monstres (niveaux, PE, attaques de la ROM ; IV 31, attaque de départ de l'espèce si une fiche est vide).
export async function stevenPartner(): Promise<StevenPartner | null> {
  const rom = await activeRom()
  const path = await activeRomPath()
  if (!rom || !path) return null
  if (cache?.sha1 === rom.sha1) return cache.p
  const t = extractSteven(createReader(await readFile(path)))
  const mons = t ? stevenMonsFrom(t) : null
  if (!mons) return null
  const p = { name: (await stevenName(rom.sha1)) ?? 'Pierre', mons }
  cache = { sha1: rom.sha1, p }
  return p
}

export function stevenMonsFrom(t: StevenMon[]): StoredMon[] | null {
  moveIds ??= new Map(gameDex.moves.all().map((m) => [m.num, m.id]))
  const mons: StoredMon[] = []
  for (const [k, m] of t.entries()) {
    const sid = speciesId(m.species)
    if (!sid) return null
    const sp = gameDex.species.get(sid)
    const mon: StoredMon = {
      uid: `ally-${k}`,
      species: sp.id,
      level: m.level,
      exp: expForLevel(0, m.level),
      nature: GEN3_NATURES[m.nature] ?? 'hardy',
      ability: sp.abilities[0],
      ivs: { hp: m.iv, atk: m.iv, def: m.iv, spa: m.iv, spd: m.iv, spe: m.iv },
      evs: { hp: m.evs[0], atk: m.evs[1], def: m.evs[2], spe: m.evs[3], spa: m.evs[4], spd: m.evs[5] },
      moves: m.moves.map((x) => moveIds!.get(x)).filter((x): x is string => !!x),
      shiny: false,
      gender: 'M',
      ball: 'pokeball',
      originGame: 'emerald',
      originTrainer: '',
      caughtAt: 0,
      currentHp: 1,
      friendship: 255
    }
    mon.currentHp = computeStats(mon)?.hp ?? 1
    mons.push(mon)
  }
  return mons
}

// Nom de Pierre : le dresseur de la table dont l'équipe est Airmure (Peau de Métal) niveau 57 et Métalosse niveau 58.
async function stevenName(sha1: string): Promise<string | null> {
  try {
    const table = JSON.parse(await readFile(join(cacheDirFor(sha1), 'trainers.json'), 'utf-8')) as { name: string; party: { species: number; level: number }[] }[]
    return table.find((t) => t.party.length === 6 && t.party.some((m) => m.species === 227 && m.level === 57) && t.party.some((m) => m.species === 376 && m.level === 58))?.name.trim() ?? null
  } catch {
    return null
  }
}
