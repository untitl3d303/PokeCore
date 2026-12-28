// Guichets en PCo de Blanc 2 (objets et CT) : articles et prix lus dans la ROM, payés avec les PCo du tournoi et du Métro.
import { tr } from '@shared/lang/tr'
import { MAX_STACK } from '@shared/shop'
import type { ShopAct, ShopLine, ShopView } from '@shared/shopTypes'
import { itemFromUnys } from '@shared/unysItems'
import { UNYS_CUP } from '@shared/unysRunCup'
import { itemLabel, itemNumberOf } from './bagUse'
import { loadGameNames } from './frNames'
import { readGen5Shops } from './nds/gen5/gen5Shops'
import { nzBuyRefusal, nzNoteBuy } from './nuzlocke'
import { loadSave, writeSave } from './saveStore'
import { itemKey } from './storyOps'
import { unysRom } from './unysData'

export const UNYS_BP_TMS = 1 // genre 0 : les objets ; 1 : les CT, qu'on ne porte qu'une fois

export async function unysBpShop(kind: number, act?: ShopAct): Promise<ShopView> {
  const rom = await unysRom()
  const save = await loadSave()
  const names = await loadGameNames()
  const rows = (rom ? readGen5Shops(rom).battlePoints[kind] ?? [] : [])
    .map((r) => ({ id: itemFromUnys(r.item), price: r.price }))
    .filter((r) => r.id > 0)
  const points = (): number => save.story.vars[UNYS_CUP.points] ?? 0
  let message: string | undefined
  if (act?.type === 'buy' && Number.isInteger(act.qty) && act.qty > 0) {
    const row = rows.find((r) => itemKey(r.id) === act.key)
    if (row) {
      const owned = save.items[act.key] ?? 0
      message = nzBuyRefusal(save, act.key, act.qty) ?? undefined
      if (message) void 0
      else if (owned + act.qty > (kind === UNYS_BP_TMS ? 1 : MAX_STACK)) message = tr('Tu ne peux pas en porter autant.', "You can't carry that many.")
      else if (points() < row.price * act.qty) message = tr("Tu n'as pas assez de PCo.", "You don't have enough BP.")
      else {
        save.story.vars[UNYS_CUP.points] = points() - row.price * act.qty
        save.items[act.key] = owned + act.qty
        nzNoteBuy(save, act.key, act.qty)
        await writeSave(save)
      }
    }
  }
  const buy = rows.map(({ id, price }): ShopLine => {
    const key = itemKey(id)
    return { key, num: itemNumberOf(key), name: itemLabel(key, names), price, owned: save.items[key] ?? 0, desc: names?.itemDescs?.[itemNumberOf(key)] || undefined }
  })
  return { money: points(), unit: 'PCo', buy, sell: [], message }
}
