// Sinnoh : services des personnages (échanges, amitié, effaceur de capacités), lus dans la ROM Platine.
import { sinnohLearnset } from './source/sinnohLearn'
import type { StoredMon } from '@shared/mon'
import type { SaveData } from '@shared/mon'
import { itemFromDs } from '@shared/sinnohItems'
import { gameDex } from './gameData'
import { computeStats, createWithMoves } from './dex'
import { GEN3_NATURES } from './daycare'
import { loadGrowth } from './growthStore'
import { readGen4Text } from './nds/gen4/gen4Text'
import { TEXT_ARCHIVE } from './nds/gen4/gen4Names'
import type { NdsRom } from './nds/ndsRom'
import { itemKey } from './storyOps'
import { Dex } from '@pkmn/dex'
import { compatIndex, emptyDaycare, levelAfter } from '@shared/daycare'
import { compatOf } from './daycare'
import { readTutorMoves } from './sinnohTutors'
import { platinumRom } from './sinnohData'
import { isHgss } from './nds/hgss/hgssRom'
import { writeSave } from './saveStore'

export interface NpcTrade {
  species: number
  ivs: StoredMon['ivs']
  otId: number
  pid: number
  item: number // numéro DS
  wanted: number
  nickname: string
  ot: string
}

/** Les échanges proposés par des personnages (une entrée de 20 mots chacun) et leurs noms. */
export function readNpcTrades(rom: NdsRom): NpcTrade[] {
  const langs = ['fra', 'eng', 'ita', 'spa', 'ger']
  let files: Buffer[] = isHgss(rom) ? rom.narc('a/1/1/2') : [] // HeartGold : archive sans nom, même disposition
  for (const l of isHgss(rom) ? [] : langs) {
    // ROM française : resource/fra ; ROM anglaise : fielddata
    const path = [...rom.files.keys()].find((k) => (k.startsWith(`resource/${l}/`) || k.startsWith('fielddata/')) && k.endsWith('_trade/fld_trade.narc'))
    if (path) { files = rom.narc(path); break }
  }
  // les noms : la banque d'une ligne courte par surnom puis par dresseur
  const names = rom.narc(TEXT_ARCHIVE).map(readGen4Text).find((t) => t.length === files.length * 2 && t.every((l) => l.length > 0 && l.length <= 10)) ?? []
  return files.map((b, i) => {
    const w = (n: number): number => b.readUInt32LE(n * 4)
    return {
      species: w(0),
      ivs: { hp: w(1), atk: w(2), def: w(3), spe: w(4), spa: w(5), spd: w(6) },
      otId: w(8), pid: w(14), item: w(15), wanted: w(19),
      nickname: names[i] ?? '', ot: names[files.length + i] ?? ''
    }
  })
}

const trades = async (): Promise<NpcTrade[]> => {
  const rom = await platinumRom()
  return rom ? readNpcTrades(rom) : []
}

const SHARDS = [72, 73, 74, 75] // tessons rouge, bleu, jaune, vert (numéros DS)

const moveId = (num: number): string | undefined => gameDex.moves.all().find((m) => m.num === num)?.id as string | undefined

/** Attaques que ce maître peut apprendre à ce monstre (règles de la 4e génération). */
async function teachable(mon: StoredMon | undefined, place: number): Promise<number[]> {
  const rom = await platinumRom()
  if (!rom || !mon || mon.egg !== undefined) return []
  const set = new Set<string>()
  for (let id: string | undefined = mon.species; id; ) {
    const sp = Dex.species.get(id)
    const learn = (await sinnohLearnset(sp.id)) ?? (await Dex.learnsets.get(sp.id)).learnset ?? (await Dex.learnsets.get(sp.baseSpecies)).learnset ?? {}
    for (const [move, ways] of Object.entries(learn)) if (ways.includes('4T')) set.add(move)
    id = sp.prevo || undefined
  }
  return readTutorMoves(rom)
    .filter((t) => t.place === place)
    .map((t) => t.move)
    .filter((n) => {
      const id = moveId(n)
      return !!id && set.has(id) && !mon.moves.includes(id)
    })
}

const priceOf = async (move: number): Promise<number[] | undefined> => {
  const rom = await platinumRom()
  return rom ? readTutorMoves(rom).find((t) => t.move === move)?.cost : undefined
}

/** Demandes des scripts ; undefined = pas de ce module. */
export async function sinnohService(op: string, a: number[], save: SaveData): Promise<number | undefined> {
  const mon = (slot: number): StoredMon | undefined => save.party[slot]
  switch (op) {
    case 'sinnohtradeinfo': { // a = [échange, 0 : reçu / 1 : demandé]
      const t = (await trades())[a[0]]
      return t ? (a[1] ? t.wanted : t.species) : 0
    }
    case 'sinnohtrade': { // a = [échange, case donnée] : le reçu garde le niveau du donné
      const t = (await trades())[a[0]]
      const given = mon(a[1])
      const species = t && gameDex.species.all().find((s) => s.num === t.species)?.id
      if (!t || !given || !species) return 0
      const growth = await loadGrowth()
      const got = await createWithMoves(species, given.level, { originTrainer: t.ot, nature: GEN3_NATURES[t.pid % 25], growthRate: growth?.growthRate[t.species] })
      if (!got) return 0
      got.ivs = t.ivs
      got.nickname = t.nickname || undefined
      got.shiny = false
      const item = t.item ? itemFromDs(t.item) : 0
      if (item) got.heldItem = itemKey(item)
      got.currentHp = computeStats(got)?.hp ?? got.currentHp
      save.party[a[1]] = got
      break
    }
    case 'sinnohfriend': return mon(a[0])?.egg === undefined ? (mon(a[0])?.friendship ?? 70) : 0
    case 'sinnohbefriend': { // a = [points, case]
      const m = mon(a[1])
      if (!m) return 0
      m.friendship = Math.max(0, Math.min(255, (m.friendship ?? 70) + a[0]))
      break
    }
    case 'sinnohforget': { // a = [case, rang de l'attaque]
      const m = mon(a[0])
      if (!m || m.moves.length < 2 || a[1] >= m.moves.length) return 0
      m.moves.splice(a[1], 1)
      m.pp?.splice(a[1], 1)
      m.ppUps?.splice(a[1], 1)
      break
    }
    case 'sinnohtutorat': return (await teachable(mon(a[0]), a[1]))[a[2]] ?? 0
    case 'sinnohtutorprice': { // les quatre prix, un par chiffre en base 16
      const cost = await priceOf(a[0])
      return cost ? cost.reduce((n, x, i) => n + x * 16 ** i, 0) : 0
    }
    case 'sinnohtutorafford': case 'sinnohtutorpay': {
      const cost = await priceOf(a[0])
      const keys = SHARDS.map((n) => itemKey(itemFromDs(n)))
      if (!cost || cost.some((x, i) => (save.items[keys[i]] ?? 0) < x)) return 0
      if (op === 'sinnohtutorafford') return 1
      cost.forEach((x, i) => { if (x) save.items[keys[i]] -= x })
      break
    }
    case 'sinnohsetmove': { // a = [case, rang, attaque]
      const m = mon(a[0])
      const id = moveId(a[2])
      if (!m || !id) return 0
      const i = Math.min(a[1], m.moves.length, 3)
      m.moves[i] = id
      const pp = gameDex.moves.get(id).pp
      if (m.pp) m.pp[i] = pp
      if (m.ppUps) m.ppUps[i] = 0
      break
    }
    case 'sinnohdaycompat': return compatIndex(await compatOf(save.daycare ?? emptyDaycare()))
    case 'sinnohdaylevel': {
      const s = save.daycare?.mons[a[0]]
      if (!s) return 0
      return levelAfter(s, (await loadGrowth())?.growthRate[gameDex.species.get(s.mon.species).num] ?? 0)
    }
    case 'sinnohboxmons': return save.party.filter((p) => p.egg === undefined).length + save.pc.boxes.flat().filter(Boolean).length
    case 'sinnohsafari': { // a = [0 : entrée, 1 : sortie, puis l'endroit d'entrée où revenir à la fin]
      const from = a.length > 4 ? { group: a[1], index: a[2], x: a[3], y: a[4] } : undefined
      save.safari = a[0] ? undefined : { balls: 30, steps: 500, from }
      break
    }
    default: return undefined
  }
  await writeSave(save)
  return 1
}
