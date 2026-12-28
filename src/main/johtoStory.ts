// Johto : ce que les scènes d'histoire demandent à la partie (Coup d'Boule, Pichu Troizépi, renseignements sur une créature).
import { johtoUnownCount } from './johtoUnown'
import { johtoHeadbuttTree } from './johtoHeadbutt'
import { johtoDowse } from './johtoDowsing'
import { Dex } from '@pkmn/dex'
import type { SaveData, StoredMon } from '@shared/mon'
import { conditionsOf, MAX_CONDITION } from '@shared/pokeblock'
import { itemFromDs } from '@shared/sinnohItems'
import { computeStats, createWithMoves } from './dex'
import { gameDex } from './gameData'
import { loadGrowth } from './growthStore'
import { addCaptured } from './captureSave'
import { hgssTutorCompat } from './nds/hgss/hgssMoves'
import { relearnableMoves } from './moveTutor'
import { writeSave } from './saveStore'
import { platinumRom } from './sinnohData'
import { itemKey } from './storyOps'

const HEADBUTT = 29
const ZAP_PLATE = 300 // Plaque Volt (numéro DS)
const PICHU_MOVES = ['helpinghand', 'volttackle', 'swagger', 'painsplit']
// Types dans l'ordre de la 4e génération (9 : type « ??? »)
const TYPES = ['Normal', 'Fighting', 'Flying', 'Poison', 'Ground', 'Rock', 'Bug', 'Ghost', 'Steel', '???', 'Fire', 'Water', 'Grass', 'Electric', 'Psychic', 'Ice', 'Dragon', 'Dark']
const CONDITIONS = ['cool', 'beauty', 'cute', 'smart', 'tough', 'sheen'] as const

let compat: number[][] | undefined

async function givePichu(save: SaveData): Promise<number> {
  if (save.party.length >= 6) return 0
  const growth = await loadGrowth()
  const mon = await createWithMoves('pichu', 30, { originTrainer: save.trainerName, nature: 'Naughty', growthRate: growth?.growthRate[172] })
  if (!mon) return 0
  mon.moves = [...PICHU_MOVES]
  mon.pp = undefined
  mon.gender = 'F'
  mon.shiny = false
  mon.heldItem = itemKey(itemFromDs(ZAP_PLATE))
  mon.currentHp = computeStats(mon)?.hp ?? mon.currentHp
  addCaptured(save, mon, 'gift')
  await writeSave(save)
  return 1
}

/** Demandes des scripts ; undefined = pas de ce module. */
export async function johtoStoryService(op: string, a: number[], save: SaveData): Promise<number | undefined> {
  const mon: StoredMon | undefined = save.party[a[0]]?.egg === undefined ? save.party[a[0]] : undefined
  switch (op) {
    case 'johtodowsing': return johtoDowse(save, a)
    case 'johtoheadbutttree': return johtoHeadbuttTree(save, a)
    case 'johtoheadbutt': {
      const rom = await platinumRom()
      if (!rom || !mon) return 0
      compat ??= hgssTutorCompat(rom)
      return compat[gameDex.species.get(mon.species).num]?.includes(HEADBUTT) ? 1 : 0
    }
    case 'johtopichu': return givePichu(save)
    case 'johtounown': return johtoUnownCount(save, a[0])
    case 'johtogender': return mon?.gender === 'M' ? 0 : mon?.gender === 'F' ? 1 : 2
    case 'johtoevs': return mon ? Object.values(mon.evs).reduce((n, x) => n + x, 0) : 0
    case 'johtorelearn': return mon && (await relearnableMoves(mon)).length ? 1 : 0
    case 'johtotypes': { // les deux types, un par octet ; un seul type est répété
      if (!mon) return 9 | (9 << 8)
      const [first, second] = Dex.species.get(mon.species).types.map((t) => TYPES.indexOf(t))
      return first | ((second ?? first) << 8)
    }
    case 'johtocondition': { // a = [case, condition, points] : lustre plein = plus rien
      if (!mon) return 0
      const cond = conditionsOf(mon)
      const key = CONDITIONS[a[1]]
      if (!key || cond.sheen >= MAX_CONDITION) return 0
      mon.cond = { ...cond, [key]: Math.min(MAX_CONDITION, cond[key] + a[2]) }
      await writeSave(save)
      return 1
    }
  }
  return undefined
}
