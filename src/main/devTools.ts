import { tr } from '@shared/lang/tr'
import type { DevAction, DevCatalog, DevMon, DevOption, DevResult, DevSpot, DevView } from '@shared/dev'
import { expForLevel } from '@shared/exp'
import { PARTY_MAX, addToPc } from '@shared/pcStorage'
import { STAT_IDS, type SaveData, type StoredMon } from '@shared/mon'
import { stampNew, taint } from '@shared/trust'
import { loadGameNames } from './frNames'
import { gameDex, LAST_GEN, levelUpMoves } from './gameData'
import { MAX_SPECIES } from '@shared/randomizer/options'
import { loadGrowth } from './growthStore'
import { computeStats, createMon } from './dex'
import { devForceRules, devLoad, devStore } from './saveStore'
import { getRun, setRun } from './runStore'
import { cleanRules, type GameRules } from '@shared/rules'
import { BALLS } from './storyOps'

// Menu développeur (outil de test). Toute modification « salit » la partie : plus rien n'y est certifiable.

export async function devCatalog(): Promise<DevCatalog> {
  const names = await loadGameNames()
  const species: DevOption[] = []
  for (const s of gameDex.species.all()) {
    if (!s.exists || s.num < 1 || s.num > MAX_SPECIES || s.forme) continue
    species.push({ id: s.id, num: s.num, name: names?.species[s.num] || s.name })
  }
  const moves: DevOption[] = []
  for (const m of gameDex.moves.all()) {
    if (!m.exists || m.num < 1 || (m.isNonstandard && m.isNonstandard !== 'Future') || m.gen > LAST_GEN) continue
    moves.push({ id: m.id, num: m.num, name: names?.moves[m.num] || m.name })
  }
  moves.sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  const items: DevOption[] = BALLS.map((id, i) => ({ id, num: i + 1, name: names?.items?.[i + 1] || id }))
  if (names?.items) for (let n = BALLS.length + 1; n < names.items.length; n++) if (names.items[n]) items.push({ id: `item:${n}`, num: n, name: names.items[n] })
  return { species, moves, natures: [...gameDex.natures.all()].map((n) => n.id), items }
}

function spotMon(save: SaveData, spot: DevSpot): StoredMon | null {
  if (spot.where === 'party') return save.party[spot.index] ?? null
  return save.pc.boxes[spot.box]?.[spot.slot] ?? null
}

async function buildView(slotId: string, save: SaveData, active: boolean): Promise<DevView> {
  const names = await loadGameNames()
  const mons: DevMon[] = []
  const label = (m: StoredMon): string => m.nickname ?? (names?.species[gameDex.species.get(m.species).num] || m.species)
  save.party.forEach((mon, index) => mons.push({ spot: { where: 'party', index }, mon, label: label(mon) }))
  save.pc.boxes.forEach((box, b) => box.forEach((mon, slot) => mon && mons.push({ spot: { where: 'pc', box: b, slot }, mon, label: label(mon) })))
  return { slotId, active, trainerName: save.trainerName, money: save.money, shinyOdds: save.shinyOdds || 8192, tainted: save.tainted === true, mons, items: save.items }
}

export async function devGet(slotId: string): Promise<DevResult> {
  const r = await devLoad(slotId)
  return r ? { ok: true, view: await buildView(slotId, r.data, r.active) } : { ok: false, message: tr('Sauvegarde introuvable.', 'Save not found.') }
}

// Règles de la partie ouverte, même celles figées au début (mode, Mode K.O., Nuzlocke, Random). Avant la fin du discours
// du Prof., rien n'est figé : run.json suffit. Après, le Random ne va que dans la sauvegarde (run.json = prochaine partie).
export async function devRules(raw: unknown): Promise<GameRules> {
  const r = cleanRules(raw, getRun())
  const { random, ...rest } = r
  return setRun((await devForceRules(r)) ? rest : { ...rest, random })
}

const clampInt = (v: unknown, min: number, max: number): number => Math.min(max, Math.max(min, Math.floor(Number(v) || 0)))

export async function devAct(slotId: string, action: DevAction): Promise<DevResult> {
  const r = await devLoad(slotId)
  if (!r) return { ok: false, message: tr('Sauvegarde introuvable.', 'Save not found.') }
  const save = r.data
  const fail = async (message: string): Promise<DevResult> => ({ ok: false, message, view: await buildView(slotId, save, r.active) })
  switch (action.type) {
    case 'give': {
      const sp = gameDex.species.get(action.species)
      if (!sp.exists) return fail(tr('Espèce inconnue.', 'Unknown species.'))
      const level = clampInt(action.level, 1, 100)
      const growth = await loadGrowth()
      const rate = growth?.growthRate[sp.num]
      const moves = (action.moves ?? []).filter((m) => gameDex.moves.get(m).exists).slice(0, 4)
      const mon = createMon(sp.id, level, { growthRate: rate, originTrainer: save.trainerName, nature: action.nature && gameDex.natures.get(action.nature).exists ? action.nature : undefined, moves: moves.length ? moves : undefined })
      if (!mon) return fail(tr('Création impossible.', 'Could not create it.'))
      if (moves.length === 0) {
        const learned = await levelUpMoves(sp.id, level)
        if (learned.length) mon.moves = learned
      }
      mon.shiny = action.shiny === true
      mon.illegit = true
      if (action.perfectIvs) for (const s of STAT_IDS) mon.ivs[s] = 31
      mon.exp = expForLevel(rate ?? 0, level)
      mon.currentHp = computeStats(mon)?.hp ?? 1
      stampNew(mon, save, 'gift', 'dev')
      if (save.party.length < PARTY_MAX) save.party.push(mon)
      else if (!addToPc(save.pc, mon)) return fail(tr('Équipe et PC pleins.', 'Party and PC are full.'))
      const num = sp.num
      if (!save.dex.seen.includes(num)) save.dex.seen.push(num)
      if (!save.dex.caught.includes(num)) save.dex.caught.push(num)
      break
    }
    case 'edit': {
      const mon = spotMon(save, action.spot)
      if (!mon) return fail(tr('{#Mon} introuvable.', '{#Mon} not found.'))
      const p = action.patch
      mon.illegit = true
      if (p.nickname !== undefined) mon.nickname = String(p.nickname).slice(0, 10) || undefined
      if (p.level !== undefined) {
        mon.level = clampInt(p.level, 1, 100)
        const growth = await loadGrowth()
        mon.exp = expForLevel(growth?.growthRate[gameDex.species.get(mon.species).num] ?? 0, mon.level)
      }
      if (p.nature !== undefined && gameDex.natures.get(p.nature).exists) mon.nature = p.nature
      if (p.ability !== undefined && gameDex.abilities.get(p.ability).exists) mon.ability = p.ability
      if (p.shiny !== undefined) mon.shiny = p.shiny === true
      if (p.gender === 'M' || p.gender === 'F' || p.gender === 'N') mon.gender = p.gender
      if (p.heldItem !== undefined) mon.heldItem = p.heldItem || undefined
      if (p.moves !== undefined) {
        const moves = p.moves.filter((m) => gameDex.moves.get(m).exists).slice(0, 4)
        if (moves.length === 0) return fail(tr('Il faut au moins une attaque.', 'At least one move is required.'))
        mon.moves = moves
        mon.pp = moves.map((m) => gameDex.moves.get(m).pp)
      }
      if (p.ivs) for (const s of STAT_IDS) if (p.ivs[s] !== undefined) mon.ivs[s] = clampInt(p.ivs[s], 0, 31)
      if (p.evs) for (const s of STAT_IDS) if (p.evs[s] !== undefined) mon.evs[s] = clampInt(p.evs[s], 0, 255)
      const max = computeStats(mon)?.hp ?? 1
      mon.currentHp = p.currentHp !== undefined ? clampInt(p.currentHp, 0, max) : Math.min(max, Math.max(mon.currentHp, 1))
      if (p.level !== undefined || p.ivs || p.evs || p.nature !== undefined) mon.currentHp = max
      break
    }
    case 'delete': {
      if (!spotMon(save, action.spot)) return fail(tr('{#Mon} introuvable.', '{#Mon} not found.'))
      if (action.spot.where === 'party') save.party.splice(action.spot.index, 1)
      else save.pc.boxes[action.spot.box][action.spot.slot] = null
      break
    }
    case 'healAll': {
      const all = [...save.party, ...save.pc.boxes.flat().filter((m): m is StoredMon => m !== null)]
      for (const m of all) {
        m.currentHp = computeStats(m)?.hp ?? m.currentHp
        delete m.status
        m.pp = m.moves.map((mv) => gameDex.moves.get(mv).pp)
      }
      break
    }
    case 'shinyOdds':
      save.shinyOdds = clampInt(action.odds, 1, 1_000_000)
      break
    case 'money':
      save.money = clampInt(action.amount, 0, 999_999)
      break
    case 'allItems': {
      const names = await loadGameNames()
      if (!names?.items) return fail(tr('ROM non lue : noms des objets introuvables.', 'ROM not read: item names not found.'))
      for (let n = 1; n < names.items.length; n++) {
        const name = names.items[n]
        const pocket = names.itemPockets?.[n]
        if (!name || /^[?]+$/.test(name) || !pocket || pocket === 2 || (n >= 339 && n <= 346)) continue
        save.items[n <= BALLS.length ? BALLS[n - 1] : `item:${n}`] = 999
      }
      break
    }
    case 'item': {
      const qty = clampInt(action.qty, 0, 999)
      if (qty === 0) delete save.items[action.key]
      else save.items[action.key] = qty
      break
    }
    default:
      return fail(tr('Action inconnue.', 'Unknown action.'))
  }
  taint(save)
  await devStore(slotId, save)
  return { ok: true, view: await buildView(slotId, save, r.active) }
}
