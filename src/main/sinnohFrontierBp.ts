// Points de combat (PCo) de Sinnoh et Johto : les lire, les dépenser au Service d'Échange et chez les maîtres des
// capacités. Tout est vérifié ici, et les points partent dans le même enregistrement que ce qu'ils paient.
import type { DsBpAsk, DsTutorMove } from '@shared/sinnohFrontierFlow'
import { DS_POINTS_MAX, dsFrontier } from '@shared/sinnohFrontier'
import { itemToDs } from '@shared/sinnohItems'
import { tr } from '@shared/lang/tr'
import type { SaveData, StoredMon } from '@shared/mon'
import type { ShopAct, ShopLine, ShopView } from '@shared/shopTypes'
import { itemNumberOf, itemLabel } from './bagUse'
import { gameDex } from './gameData'
import { loadGameNames } from './frNames'
import { readDsFrontierShop, type DsFrontierShop } from './nds/gen4/gen4FrontierShop'
import { isHgss } from './nds/hgss/hgssRom'
import { hgssTutorCompat, hgssTutors, type HgssTutor } from './nds/hgss/hgssMoves'
import { nzBuyRefusal, nzNoteBuy } from './nuzlocke'
import { loadSave, writeSave } from './saveStore'
import { platinumRom } from './sinnohData'
import { sinnohService } from './sinnohServices'
import { itemKey } from './storyOps'

const BAG_MAX = 999
const TM_MAX = 99
const roomFor = (save: SaveData, id: number, count: number): boolean => {
  const ds = itemToDs(id)
  return (save.items[itemKey(id)] ?? 0) + count <= (ds >= 328 && ds < 428 ? TM_MAX : BAG_MAX)
}

/** Retire les points s'il y en a assez ; jamais sous zéro. */
function spend(save: SaveData, price: number): boolean {
  const f = dsFrontier(save)
  if (!Number.isInteger(price) || price < 0 || f.points < price) return false
  f.points -= price
  return true
}

async function tutorsFor(mon: StoredMon | undefined, tutor: number): Promise<HgssTutor[]> {
  const rom = await platinumRom()
  if (!rom || !isHgss(rom) || !mon || mon.egg !== undefined) return []
  const can = new Set(hgssTutorCompat(rom)[gameDex.species.get(mon.species).num] ?? [])
  const known = new Set(mon.moves.map((m) => gameDex.moves.get(m).num))
  return hgssTutors(rom).filter((t) => t.tutor === tutor && can.has(t.move) && !known.has(t.move))
}

export async function dsBpCall(req: DsBpAsk): Promise<unknown> {
  const save = await loadSave()
  switch (req.op) {
    case 'bp': {
      const f = dsFrontier(save)
      if (req.action === 0) return f.points
      if (req.action === 3) return f.points >= req.value ? 1 : 0
      if (req.action === 1) f.points = Math.min(DS_POINTS_MAX, f.points + Math.max(0, req.value))
      else if (!spend(save, req.value)) return 0
      await writeSave(save)
      return 1
    }
    case 'buyitem': {
      if (req.id <= 0 || req.count <= 0 || !roomFor(save, req.id, req.count) || !spend(save, req.price)) return 0
      save.items[itemKey(req.id)] = (save.items[itemKey(req.id)] ?? 0) + req.count
      await writeSave(save)
      return 1
    }
    case 'tutormoves': {
      const names = (await loadGameNames())?.moves ?? []
      return (await tutorsFor(save.party[req.slot], req.tutor)).map((t): DsTutorMove => ({ move: t.move, cost: t.cost, name: names[t.move] ?? String(t.move) }))
    }
    case 'tutorprice': {
      const rom = await platinumRom()
      return (rom && isHgss(rom) && hgssTutors(rom).find((t) => t.move === req.move)?.cost) || 0
    }
    case 'teach': {
      // l'attaque est apprise et payée d'un coup : le même enregistrement
      const mon = save.party[req.slot]
      if (!mon || !spend(save, req.price)) return 0
      if (await sinnohService('sinnohsetmove', [req.slot, req.at, req.move], save)) return 1
      dsFrontier(save).points += req.price
      return 0
    }
  }
}

async function shopData(): Promise<DsFrontierShop | null> {
  const rom = await platinumRom()
  return rom && !isHgss(rom) ? readDsFrontierShop(rom) : null
}

/** La boutique ouverte par le script : `items[0]` négatif = guichet en PCo (-1 : le 0, -2 : le 1). */
export const dsBpShopKind = (items: unknown): number | null => (Array.isArray(items) && typeof items[0] === 'number' && items[0] < 0 ? -1 - items[0] : null)

export async function dsBpShop(kind: number, act?: ShopAct): Promise<ShopView> {
  const data = await shopData()
  const save = await loadSave()
  const names = await loadGameNames()
  const ids = data?.lists[kind] ?? []
  let message: string | undefined
  if (act && data) {
    const id = ids.find((n) => itemKey(n) === act.key)
    const price = (id === undefined ? 0 : data.prices.get(id) ?? 0) * act.qty
    const nz = id === undefined ? null : nzBuyRefusal(save, act.key, act.qty)
    if (act.type !== 'buy' || id === undefined || !Number.isInteger(act.qty) || act.qty < 1) message = undefined
    else if (nz) message = nz
    else if (dsFrontier(save).points < price) message = data.refused
    else if (!roomFor(save, id, act.qty)) message = tr('Tu ne peux pas en porter autant.', "You can't carry that many.")
    else {
      spend(save, price)
      save.items[act.key] = (save.items[act.key] ?? 0) + act.qty
      nzNoteBuy(save, act.key, act.qty)
      await writeSave(save)
    }
  }
  const buy = ids.map((id): ShopLine => {
    const key = itemKey(id)
    return { key, num: itemNumberOf(key), name: itemLabel(key, names), price: data?.prices.get(id) ?? 0, owned: save.items[key] ?? 0, desc: names?.itemDescs?.[itemNumberOf(key)] || undefined }
  })
  return { money: dsFrontier(save).points, unit: 'PCo', buy, sell: [], message }
}
