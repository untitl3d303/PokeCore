// Ce que les scripts de Platine offrent : rubans, conditions de concours, Jardin Trophée, empreintes, meubles de la villa.
import { Dex } from '@pkmn/dex'
import { dsRibbonsOf, GIFT, RIBBON, TROPHY_MONS } from '@shared/dsGifts'
import { isHgss } from './nds/hgss/hgssRom'
import { footprints, ribbonNames, trophyMons } from './nds/gen4/gen4Gifts'
import type { SaveData, StoredMon } from '@shared/mon'
import { platinumRom } from './sinnohData'
import { writeSave } from './saveStore'

const EGG = (m: StoredMon): boolean => m.egg !== undefined
const CONDITIONS = ['cool', 'beauty', 'cute', 'smart', 'tough'] as const
const PRINT_STATE_VARS = [0x404f, 0x4050, 0x4051, 0x4052, 0x4053] // empreintes d'argent des cinq bâtiments
const SILVER_PRINT = 2

/** Rubans d'un {#Mon} par leur rang de Platine : concours, reçus par script, Hoenn (concours et artiste). */
export function ribbonsOf(m: StoredMon): number[] {
  const out = new Set<number>()
  m.sinnohRibbons?.forEach((n, type) => { for (let r = 0; r < Math.min(4, n); r++) out.add(RIBBON.contest + type * 4 + r) })
  m.contestRibbons?.forEach((n, type) => { for (let r = 0; r < Math.min(4, n); r++) out.add(RIBBON.hoennContest + type * 4 + r) })
  for (const id of dsRibbonsOf(m.ribbons) ?? []) out.add(id)
  return [...out].sort((a, b) => a - b)
}

/** Pose un ruban ; false s'il l'avait déjà (ou si c'est un œuf). */
export function giveRibbon(m: StoredMon | undefined, id: number): boolean {
  if (!m || EGG(m) || id < 0 || id >= RIBBON.count || ribbonsOf(m).includes(id)) return false
  if (id >= RIBBON.contest && id < RIBBON.contest + 20) {
    const [type, rank] = [Math.floor((id - RIBBON.contest) / 4), (id - RIBBON.contest) % 4]
    const list = [...(m.sinnohRibbons ?? [0, 0, 0, 0, 0])]
    list[type] = Math.max(list[type] ?? 0, rank + 1)
    m.sinnohRibbons = list
  } else m.ribbons = [...(m.ribbons ?? []), id === RIBBON.effort ? 'effort' : `ds:${id}`]
  return true
}

/** Tour de Combat : Nabil battu en Solo (ruban Capacité, puis Grande Capacité), ou 50 victoires d'affilée en Duo. */
export function towerRibbons(save: SaveData, mode: string, picks: string[], brain: 0 | 1 | null, streak: number): void {
  const id = mode === 'single' && brain !== null ? (brain ? RIBBON.greatAbility : RIBBON.ability) : mode === 'double' && streak >= 50 ? RIBBON.doubleAbility : null
  if (id !== null) for (const m of save.party) if (picks.includes(m.uid)) giveRibbon(m, id)
}

const speciesNum = (m: StoredMon): number => Dex.species.get(m.species).num

async function furniture(id: number, save: SaveData): Promise<number> {
  const count = save.dsCounts ?? {}
  const streaks = save.dsFrontier?.streaks ?? {}
  const won = (b: string): boolean => Object.entries(streaks).some(([k, s]) => k.startsWith(`${b}:`) && s.record > 0)
  // rangs « meuble + 1 » ; les seuils viennent de la décompilation
  switch (id) {
    case 13: return Number(['tower', 'factory', 'castle', 'hall', 'arcade'].every(won))
    case 14: return Number(PRINT_STATE_VARS.some((v) => (save.story.vars[v] ?? 0) >= SILVER_PRINT))
    case 15: return Number((count.hof ?? (save.hallOfFame ? 1 : 0)) >= 10)
    case 16: return Number((count.ground ?? 0) >= 50)
    case 17: return Number((count.planted ?? 0) >= 50)
    case 18: return Number((count.hatched ?? 0) >= 30)
    case 20: return Number((save.steps ?? 0) >= 300000)
  }
  return 1
}

export async function sinnohGiftService(op: string, a: number[], save: SaveData): Promise<number | null> {
  if (op !== 'sinnohgift') return null
  const [code, x = 0, y = 0] = a
  const mon = save.party[x]
  switch (code) {
    case GIFT.ribbonCount: return new Set(save.party.filter((m) => !EGG(m)).flatMap(ribbonsOf)).size
    case GIFT.ribbonHas: return mon && !EGG(mon) && ribbonsOf(mon).includes(y) ? 1 : 0
    case GIFT.ribbonGive: {
      if (!giveRibbon(mon, y)) return 0
      await writeSave(save)
      return 1
    }
    case GIFT.champion: { // Ligue vaincue : ruban de Champion à toute l'équipe, et une entrée de plus au Panthéon
      const rom = await platinumRom()
      if (!rom || isHgss(rom)) return 0
      for (const m of save.party) giveRibbon(m, RIBBON.sinnohChamp)
      save.dsCounts = { ...save.dsCounts, hof: (save.dsCounts?.hof ?? (save.hallOfFame ? 1 : 0)) + 1 }
      await writeSave(save)
      return 1
    }
    case GIFT.condition: return mon && !EGG(mon) ? mon.cond?.[CONDITIONS[y]] ?? 0 : 0
    case GIFT.trophy: {
      const rom = await platinumRom()
      return rom && x >= 0 && x < TROPHY_MONS ? trophyMons(rom)[x] ?? 0 : 0
    }
    case GIFT.footprint: { // réponse : sorte, + 256 si l'espèce laisse une empreinte
      const rom = await platinumRom()
      if (!rom || !mon || EGG(mon)) return 0
      const num = speciesNum(mon)
      const found = footprints(rom)[num]
      return found ? found.type + (found.print && mon.species !== 'giratinaorigin' ? 256 : 0) : 0
    }
    case GIFT.furniture: return furniture(x, save)
  }
  return null
}

/** Noms et descriptions, pour la fiche. */
export async function dsRibbonNames(): Promise<string[][]> {
  const rom = await platinumRom()
  return rom ? ribbonNames(rom) : []
}
