// Pokéathlon, côté partie : points, relevés et boutique des prix du jour.
import type { SaveData } from '@shared/mon'
import { addPoints, addRecord, athlonPoints, boughtToday, buyPrize, type AthlonPrize } from '@shared/johtoAthlon'
import { todayNumber } from '@shared/dailyFlags'
import { itemFromDs } from '@shared/sinnohItems'
import { athlonPrizeTables } from './nds/hgss/hgssAthlonRom'
import { johtoCardService } from './johtoAthlonView'
import { isHgss } from './nds/hgss/hgssRom'
import { platinumRom } from './sinnohData'
import { writeSave } from './saveStore'

/** Liste du jour (dimanche = 0, comme la console) ; vide si la ROM ne la donne pas. */
async function todayPrizes(national: number): Promise<AthlonPrize[]> {
  const rom = await platinumRom()
  if (!rom || !isHgss(rom)) return []
  return athlonPrizeTables(rom)?.[new Date().getDay() + (national ? 7 : 0)] ?? []
}

export async function johtoAthlonService(op: string, a: number[], save: SaveData): Promise<number | null> {
  if (!op.startsWith('johtoathlon')) return null
  const data = save.johtoAthlon ?? {}
  const keep = async (): Promise<void> => {
    save.johtoAthlon = data
    await writeSave(save)
  }
  if (op.startsWith('johtoathloncard') || op === 'johtoathlonbuycard') return johtoCardService(op, a, data, keep)
  switch (op) {
    case 'johtoathlonpoints': { // [0 lire, 1 donner, 2 retirer, 3 assez ?, nombre]
      if (a[0] === 3) return athlonPoints(data) >= a[1] ? 1 : 0
      if (a[0] === 1 || a[0] === 2) {
        addPoints(data, a[0] === 1 ? a[1] : -a[1])
        await keep()
      }
      return athlonPoints(data)
    }
    case 'johtoathlonrecord': return Math.min(0xffff, data.records?.[a[0]] ?? 0)
    case 'johtoathlonrecadd': // [0 ajouter / 1 retirer, nombre] sur le relevé 11
      addRecord(data, 11, a[0] === 0 ? a[1] : -a[1])
      await keep()
      return 0
    case 'johtoathlonprize': { // [national, rang, 0 objet / 1 prix / 2 déjà pris]
      const prize = (await todayPrizes(a[0]))[a[1]]
      if (!prize) return 0
      if (a[2] === 2) return boughtToday(data, todayNumber()).includes(a[1]) ? 1 : 0
      return a[2] === 1 ? prize.price : itemFromDs(prize.item)
    }
    case 'johtoathlonbuy': { // [national, rang] : 1 acheté, 0 pas assez, 2 déjà pris
      const prize = (await todayPrizes(a[0]))[a[1]]
      const item = prize ? itemFromDs(prize.item) : 0
      if (!prize || !item) return 0
      return buyPrize(data, todayNumber(), a[1], prize.price)
    }
  }
  return 0
}
