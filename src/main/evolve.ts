import { toID } from '@pkmn/dex'
import type { SaveData, StoredMon } from '@shared/mon'
import { msg } from './gameLang'
import type { GameNames } from '@shared/names'
import type { EvoInfo, EvoResult } from '@shared/evolution'
import { logEvent } from '@shared/trust'
import { evolutionAllowed, gameDex, modernRules, movesLearnedAt } from './gameData'
import { computeStats } from './dex'
import { speciesName } from './frNames'
import { learnOrDefer } from './moveTutor'
import { currentRules } from './nuzlocke'
import { BEAUTY_EVO } from '@shared/pokeblock'
import { noteShinyEvolution } from './shinyHunt'

// Pierres d'évolution de la 3e génération (numéros d'objet vérifiés dans la ROM FR : 93 à 98).
const STONES: Record<string, number> = {
  'Sun Stone': 93,
  'Moon Stone': 94,
  'Fire Stone': 95,
  'Thunder Stone': 96,
  'Water Stone': 97,
  'Leaf Stone': 98,
  // Pierres qui n'existent pas sur GBA : remplacées
  'Shiny Stone': 93,
  'Dawn Stone': 93,
  'Dusk Stone': 94
}

// Évolutions dont le lieu ou l'objet n'existe pas sur GBA (champ magnétique, roche, Griffe Rasoir...) : remplacées.
const ADAPTED: Record<string, Pick<EvoOption, 'kind' | 'level' | 'item' | 'when'>> = {
  magnezone: { kind: 'stone', item: STONES['Thunder Stone'] },
  probopass: { kind: 'stone', item: STONES['Thunder Stone'] },
  leafeon: { kind: 'stone', item: STONES['Leaf Stone'] },
  glaceon: { kind: 'stone', item: STONES['Moon Stone'] },
  weavile: { kind: 'level', level: 30, when: 'night' },
  gliscor: { kind: 'level', level: 30, when: 'night' },
  chansey: { kind: 'level', level: 20, when: 'day' },
  mantine: { kind: 'level', level: 30 }
}

export interface EvoOption {
  to: string
  kind: 'level' | 'stone' | 'friend' | 'trade'
  level?: number
  item?: number // numéro d'objet de la pierre
  held?: number // échange : numéro de l'objet que le monstre doit tenir
  move?: string // niveau : attaque que le monstre doit connaître
  when?: 'day' | 'night' // moment de la journée exigé
  beauty?: number // niveau : Beauté de concours exigée (Barpau), donnée par les blocs du Coffret
}

function hash(s: string): number {
  let h = 0
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return h
}

// Objets tenus exigés par les évolutions par échange (numéros ROM FR : Peau Metal, Roche Royale, Ecailledraco, Ameliorator, Dent Ocean, Ecailleocean).
const TRADE_ITEMS: Record<string, number> = { 'Metal Coat': 199, "King's Rock": 187, 'Dragon Scale': 201, 'Up-Grade': 218, 'Deep Sea Tooth': 192, 'Deep Sea Scale': 193 }
export const FRIENDSHIP_EVO = 220
export const START_FRIENDSHIP = 70

// Bonheur gagné à chaque niveau (3e génération : +5 sous 100, +3 sous 200, +2 ensuite).
export function gainFriendship(mon: StoredMon): void {
  const f = mon.friendship ?? START_FRIENDSHIP
  mon.friendship = Math.min(255, f + (f < 100 ? 5 : f < 200 ? 3 : 2))
}

// Évolutions possibles de ce monstre y compris bonheur et échange.
export function evolutionOptions(mon: StoredMon): EvoOption[] {
  const sp = gameDex.species.get(mon.species)
  const out: EvoOption[] = []
  if (currentRules().nz?.noEvolution) return out // Nuzlocke : pas d'évolution
  for (const id of sp.evos ?? []) {
    const evo = gameDex.species.get(id)
    if (!evo.exists || !evolutionAllowed(sp, evo)) continue
    if ((evo.gender === 'M' || evo.gender === 'F') && mon.gender !== evo.gender) continue
    if (evo.id in ADAPTED) out.push({ to: evo.id, ...ADAPTED[evo.id] })
    else if (evo.id === 'milotic' && modernRules()) out.push({ to: evo.id, kind: 'trade' })
    else if (evo.id === 'milotic') out.push({ to: evo.id, kind: 'level', level: 1, beauty: BEAUTY_EVO }) // Émeraude : à la montée de niveau avec assez de Beauté
    else if (evo.evoType === 'levelMove') out.push({ to: evo.id, kind: 'level', level: 1, move: toID(evo.evoMove) })
    else if (evo.evoType === 'useItem') {
      const item = STONES[evo.evoItem ?? '']
      if (item) out.push({ to: evo.id, kind: 'stone', item })
    } else if (evo.evoType === 'levelFriendship') {
      const cond = evo.evoCondition ?? ''
      out.push({ to: evo.id, kind: 'friend', when: /day/.test(cond) ? 'day' : /night/.test(cond) ? 'night' : undefined })
    } else if (evo.evoType === 'trade') {
      const held = evo.evoItem ? TRADE_ITEMS[evo.evoItem] : undefined
      // Objets d'échange récents (Protecteur, Électiriseur...) : absents de la ROM, l'échange seul suffit
      if (!evo.evoItem || held || evo.gen > 3) out.push({ to: evo.id, kind: 'trade', held })
    } else if (!evo.evoType && evo.evoLevel) {
      out.push({ to: evo.id, kind: 'level', level: evo.evoLevel })
    }
  }
  return out
}

function info(mon: StoredMon, to: string, names: GameNames | null, item?: string): EvoInfo {
  const from = gameDex.species.get(mon.species)
  const dest = gameDex.species.get(to)
  return {
    uid: mon.uid,
    to,
    fromName: mon.nickname || speciesName(names, mon.species) || from.name,
    toName: speciesName(names, to) || dest.name,
    fromDex: from.num,
    toDex: dest.num,
    shiny: mon.shiny,
    item
  }
}

// Évolution par niveau possible maintenant (null si aucune). Quand deux existent (Chenipan), on en choisit une par monstre.
export function levelEvolution(mon: StoredMon, names: GameNames | null, now: Date = new Date()): EvoInfo | null {
  const opts = evolutionOptions(mon).filter((o) => o.kind === 'level' && mon.level >= (o.level ?? 999))
  const stats = computeStats(mon)
  const hour = now.getHours()
  const day = hour >= 4 && hour < 20
  const ok = opts.filter((o) => {
    if (o.beauty !== undefined) return (mon.cond?.beauty ?? 0) >= o.beauty
    const cond = gameDex.species.get(o.to).evoCondition ?? ''
    if (/Attack higher than Defense/i.test(cond)) return !!stats && stats.atk > stats.def
    if (/Defense higher than Attack/i.test(cond)) return !!stats && stats.def > stats.atk
    if (/Attack and Defense are equal/i.test(cond)) return !!stats && stats.atk === stats.def
    if (o.move && !mon.moves.includes(o.move)) return false
    return !o.when || (o.when === 'day') === day
  })
  for (const o of evolutionOptions(mon)) {
    if (o.kind !== 'friend' || (mon.friendship ?? START_FRIENDSHIP) < FRIENDSHIP_EVO) continue
    if (o.when === 'day' && !day) continue
    if (o.when === 'night' && day) continue
    ok.push(o)
  }
  if (ok.length === 0) return null
  return info(mon, ok[hash(mon.uid) % ok.length].to, names)
}

// Évolution par échange possible (null si aucune) : appelée par l'échange entre joueurs (coop).
export function tradeEvolution(mon: StoredMon, names: GameNames | null): EvoInfo | null {
  const held = mon.heldItem ? Number(/^item:(\d+)$/.exec(mon.heldItem)?.[1] ?? 0) : 0
  const o = evolutionOptions(mon).find((x) => x.kind === 'trade' && (!x.held || x.held === held))
  return o ? info(mon, o.to, names) : null
}

// Évolution par pierre (null si cette pierre ne fait rien sur ce monstre).
export function stoneEvolution(mon: StoredMon, itemNum: number, key: string, names: GameNames | null): EvoInfo | null {
  const o = evolutionOptions(mon).find((x) => x.kind === 'stone' && x.item === itemNum)
  return o ? info(mon, o.to, names, key) : null
}

export function isStone(itemNum: number | null): boolean {
  return itemNum !== null && itemNum >= 93 && itemNum <= 98
}

// monstre de l'équipe qui évoluent maintenant, sauf ceux dont le joueur a refusé l'évolution à ce niveau.
export function pendingEvolutions(save: SaveData, names: GameNames | null): EvoInfo[] {
  const out: EvoInfo[] = []
  for (const mon of save.party) {
    if (mon.evoBlock === mon.level || mon.egg !== undefined) continue
    const e = levelEvolution(mon, names)
    if (e) out.push(e)
  }
  return out
}

export function findMon(save: SaveData, uid: string): StoredMon | undefined {
  return save.party.find((m) => m.uid === uid) ?? save.pc.boxes.flat().find((m) => m?.uid === uid) ?? undefined
}

// Évolution demandée à la main (menu Équipe ou PC) : ignore un refus précédent.
export function manualEvolution(save: SaveData, uid: string, names: GameNames | null): EvoInfo | null {
  const mon = findMon(save, uid)
  return mon ? levelEvolution(mon, names) : null
}

// Fait évoluer le monstre : même niveau, mêmes IV/nature ; PV max recalculés, talent gardé par rang, attaques du niveau apprises.
export async function applyEvolution(save: SaveData, uid: string, to: string, itemKey: string | undefined, names: GameNames | null, trade = false): Promise<EvoResult> {
  const mon = findMon(save, uid)
  if (!mon) return { ok: false, message: msg().impossible }
  const valid = evolutionOptions(mon).some((o) => {
    if (o.to !== to) return false
    if (o.kind === 'level') return mon.level >= (o.level ?? 999) && (o.beauty === undefined || (mon.cond?.beauty ?? 0) >= o.beauty)
    if (o.kind === 'friend') return (mon.friendship ?? START_FRIENDSHIP) >= FRIENDSHIP_EVO
    if (o.kind === 'trade') return trade && tradeEvolution(mon, names)?.to === to
    return !!itemKey
  })
  if (!valid) return { ok: false, message: msg().cannotEvolve }
  if (trade) mon.heldItem = tradeEvolution(mon, names)?.to === to && evolutionOptions(mon).find((o) => o.to === to)?.held ? undefined : mon.heldItem // l'objet d'échange est consommé
  if (itemKey) {
    if ((save.items[itemKey] ?? 0) < 1) return { ok: false, message: msg().impossible }
    save.items[itemKey] -= 1
    if (save.items[itemKey] <= 0) delete save.items[itemKey]
  }
  const before = info(mon, to, names)
  const oldSp = gameDex.species.get(mon.species)
  const newSp = gameDex.species.get(to)
  const oldMax = computeStats(mon)?.hp ?? 0
  const slot = (Object.entries(oldSp.abilities).find(([, a]) => a === mon.ability)?.[0] ?? '0') as '0' | '1'
  mon.ability = newSp.abilities[slot] ?? newSp.abilities[0]
  mon.species = newSp.id
  mon.evoBlock = undefined
  const newMax = computeStats(mon)?.hp ?? oldMax
  if (mon.currentHp > 0) mon.currentHp = Math.min(newMax, mon.currentHp + Math.max(0, newMax - oldMax))
  logEvent(mon, 'evolve', `${oldSp.id} -> ${newSp.id} (niveau ${mon.level})`)
  for (const list of [save.dex.seen, save.dex.caught]) if (!list.includes(newSp.num)) list.push(newSp.num)
  noteShinyEvolution(save, mon, trade) // dex Shiny : la nouvelle espèce compte (sauf Shiny reçu par échange)

  const out = [msg().evolved(before.fromName, before.toName)]
  const label = (id: string): string => names?.moves[gameDex.moves.get(id).num] || gameDex.moves.get(id).name
  const deferred = learnOrDefer(mon, await movesLearnedAt(mon.species, mon.level), names, out)
  for (const mv of deferred) out.push(msg().wantsLearn(label(mv)))
  return { ok: true, message: out.join(' '), learn: deferred.length > 0 ? { uid: mon.uid, moves: deferred } : undefined }
}

// Refus (touche B) : il ne sera plus proposé à ce niveau, mais reste évolutif via Équipe / PC.
export function declineEvolution(save: SaveData, uid: string): void {
  const mon = findMon(save, uid)
  if (mon) mon.evoBlock = mon.level
}
