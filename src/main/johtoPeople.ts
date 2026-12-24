// Johto : ce que les scripts des personnages changent dans la partie (créature prêtée et sa lettre, œuf offert,
// dresseur d'origine, créature chromatique imposée).
import { Dex } from '@pkmn/dex'
import type { SaveData, StoredMon } from '@shared/mon'
import { itemFromDs } from '@shared/sinnohItems'
import { computeStats, createWithMoves } from './dex'
import { GEN3_NATURES } from './daycare'
import { gameDex } from './gameData'
import { loadGrowth } from './growthStore'
import { markSeen } from './captureSave'
import { writeSave } from './saveStore'
import { platinumRom } from './sinnohData'
import { readNpcTrades } from './sinnohServices'
import { itemKey } from './storyOps'

const MAILS = Array.from({ length: 12 }, (_, i) => 137 + i) // les lettres (numéros DS)
const KENYA_MAIL = 137 // celle que porte le Piafabec prêté
const DEOXYS = ['deoxys', 'deoxysattack', 'deoxysdefense', 'deoxysspeed']
const mailKey = (ds: number): string => itemKey(itemFromDs(ds))
const loanTag = (trade: number): string => `loan${trade}-`
export const isLoan = (mon: StoredMon): boolean => mon.uid.startsWith('loan')

let shiny = false
/** La créature du combat lancé par le script doit-elle être chromatique ? */
export const johtoShiny = (): boolean => shiny

async function loan(save: SaveData, trade: number, level: number): Promise<number> {
  const rom = await platinumRom()
  const t = rom ? readNpcTrades(rom)[trade] : undefined
  const species = t && gameDex.species.all().find((s) => s.num === t.species)?.id
  if (!t || !species || save.party.length >= 6) return 0
  const growth = await loadGrowth()
  const mon = await createWithMoves(species, level, { originTrainer: t.ot, nature: GEN3_NATURES[t.pid % 25], growthRate: growth?.growthRate[t.species] })
  if (!mon) return 0
  mon.uid = loanTag(trade) + mon.uid
  mon.ivs = t.ivs
  mon.nickname = t.nickname || undefined
  mon.shiny = false
  if (t.item) mon.heldItem = mailKey(t.item) // même conversion pour un objet ordinaire
  mon.currentHp = computeStats(mon)?.hp ?? mon.currentHp
  save.party.push(mon)
  markSeen(save, mon.species, mon)
  await writeSave(save)
  return 1
}

/** Demandes des scripts ; undefined = pas de ce module. */
export async function johtoPeopleService(op: string, a: number[], save: SaveData): Promise<number | undefined> {
  switch (op) {
    case 'johtoshiny': shiny = a[0] === 1; return 1
    case 'johtoloan': return loan(save, a[0], a[1])
    case 'johtoloancheck': { // a = [échange, case] : 1 pas la bonne, 4 la seule en état, 2 tient un objet, 0 d'accord
      const mon = save.party[a[1]]
      if (!mon || !mon.uid.startsWith(loanTag(a[0]))) return 1
      if (save.party.filter((p) => p.egg === undefined && p.currentHp > 0).length < 2) return 4
      return mon.heldItem ? 2 : 0
    }
    case 'johtoloanreturn': {
      if (!save.party[a[0]] || !isLoan(save.party[a[0]])) return 0
      save.party.splice(a[0], 1)
      break
    }
    case 'johtokenya': { // a = [case, 0 : tient une lettre ? / 1 : la lettre confiée ?]
      const held = save.party[a[0]]?.heldItem
      if (!held) return 0
      return (a[1] ? [KENYA_MAIL] : MAILS).some((n) => mailKey(n) === held) ? 1 : 0
    }
    case 'johtokenyaany': { // la lettre est encore là : sur un membre de l'équipe ou rangée dans le Sac
      const key = mailKey(KENYA_MAIL)
      return save.party.some((p) => p.heldItem === key) || (save.items[key] ?? 0) > 0 ? 1 : 0
    }
    case 'johtotakemail': { // la lettre portée par la case est remise
      const mon = save.party[a[0]]
      if (!mon?.heldItem || !MAILS.some((n) => mailKey(n) === mon.heldItem)) return 0
      delete mon.heldItem
      break
    }
    case 'johtomine': { // comme la DS : 0 = le joueur est le dresseur d'origine
      const mon = save.party[a[0]]
      return mon && mon.originTrainer === save.trainerName && !mon.tradedIn && !isLoan(mon) ? 0 : 1
    }
    case 'johtotogepi': { // l'œuf qui vient d'être donné : niveau 1, Extrasenseur en plus
      const egg = [...save.party].reverse().find((p) => p.egg !== undefined && p.species === 'togepi')
        ?? save.pc.boxes.flat().find((p) => p?.egg !== undefined && p.species === 'togepi')
      if (!egg) return 0
      egg.level = 1
      egg.exp = 0
      egg.moves = [...egg.moves.filter((m) => m !== 'extrasensory').slice(0, 3), 'extrasensory']
      egg.pp = undefined
      break
    }
    case 'johtodeoxys': { // météorites : toutes les Deoxys de l'équipe changent de forme
      for (const mon of save.party) {
        if (Dex.species.get(mon.species).num !== 386) continue
        mon.species = DEOXYS[a[0]] ?? DEOXYS[0]
        mon.currentHp = Math.min(mon.currentHp, computeStats(mon)?.hp ?? mon.currentHp)
      }
      break
    }
    case 'johtoseen': {
      const id = gameDex.species.all().find((s) => s.num === a[0])?.id
      if (!id) return 0
      markSeen(save, id)
      break
    }
    default: return undefined
  }
  await writeSave(save)
  return 1
}
