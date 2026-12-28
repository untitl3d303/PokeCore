import { MAX_SPECIES } from '@shared/randomizer/options'
import { COIN_MAX } from '@shared/johtoVoltorb'
import { isSinnoh } from './sinnohPlay'
import { sealService } from './sinnohSeals'
import { poffinService } from './sinnohPoffins'
import { fashionService } from './sinnohContest'
import { Dex } from '@pkmn/dex'
import { addCaptured } from './captureSave'
import { sinnohService } from './sinnohServices'
import { sinnohLegendService } from './sinnohRoam'
import { sinnohVoyageService } from './sinnohVoyages'
import { loadGameNames } from './frNames'
import { gameDex } from './gameData'
import { loadGrowth } from './growthStore'
import { createWithMoves, perfectShiny } from './dex'
import { getRun, shinyOddsFor } from './runStore'
import { loadSave, writeSave } from './saveStore'
import { noteShinyGift } from './shinyHunt'
import { sinnohExtrasService } from './sinnohExtras'
import { sinnohGiftService } from './sinnohGifts'
import { sizeOp } from './sizeRecordOps'
import { inPyramidRun, pyramidItemOp } from './pyramidBag'
import { setSinnohAlly } from './sinnohPartner'
import { johtoPeopleService } from './johtoPeople'
import { marshService } from './sinnohMarsh'
import { dsPhotoGiftService, dsPhotoService } from './dsPhoto'
import { johtoFolkService } from './johtoFolk'
import { johtoTallyService } from './johtoTally'
import { johtoAthlonService } from './johtoAthlon'
import { johtoJuiceService } from './johtoJuice'
import { johtoTrialsService } from './johtoTrials'
import { sinnohGirl } from './sinnohPlay'
import { johtoStoryService } from './johtoStory'
import { johtoSafariService } from './johtoSafari'
import { sinnohParkService } from './sinnohPark'
import { randomFieldItem, randomStatic } from './randomizer'

// Opérations de l'histoire qui touchent à la partie (équipe, sac) : givemon, additem...
// Elles s'exécutent dans le processus principal, qui garde la partie en mémoire.

// Les 12 balles du jeu, dans l'ordre des numéros d'objets (1 à 12) -> identifiants du combat.
export const BALLS = ['masterball', 'ultraball', 'greatball', 'pokeball', 'safariball', 'netball', 'diveball', 'nestball', 'repeatball', 'timerball', 'luxuryball', 'premierball']

export function itemKey(id: number): string {
  return id >= 1 && id <= BALLS.length ? BALLS[id - 1] : `item:${id}`
}

// Numéro national (les scripts sont convertis par la machine à scripts) -> espèce Showdown.
function speciesOf(num: number): string | null {
  if (num < 1 || num > MAX_SPECIES) return null
  const s = Dex.species.all().find((x) => x.num === num && !x.forme)
  return s ? s.id : null
}

import { decorRoom, giveDecor } from './secretBaseDeco'
import { takePowder } from '@shared/berryPowder'
import { FIRST_BERRY_ITEM, LAST_BERRY_ITEM } from '@shared/berryTree'
import { sinnohBerryOp } from './sinnohBerries'
import { journalStory } from './sinnohJournal'
import { toughWordOp } from './sinnohWords'
import { unysStory } from './unysStory'
import { underService } from './sinnohUnderData'

const MAX_COINS = 9999
const hasBerry = (save: { items: Record<string, number> }): boolean => {
  for (let i = FIRST_BERRY_ITEM; i <= LAST_BERRY_ITEM; i++) if ((save.items[itemKey(i)] ?? 0) > 0) return true
  return false
}

// Renvoie la valeur que le script lira (VAR_RESULT).
export async function storyOp(op: string, a: number[]): Promise<number> {
  const save = await loadSave()
  if (inPyramidRun(save) && ['additem', 'removeitem', 'checkitem', 'checkitemspace'].includes(op)) {
    // Pyramide de Combat : les scripts donnent et prennent dans le Sac de combat (le vrai Sac n'est ni lu ni changé)
    const r = pyramidItemOp(save, op, itemKey(a[0]), a[1])
    if (op === 'additem' || op === 'removeitem') await writeSave(save)
    return r
  }
  switch (op) {
    case 'givemon': {
      const id = speciesOf(randomStatic(a[0]))
      if (!id) return 2
      const growth = await loadGrowth()
      const mon = await createWithMoves(id, a[1], {
        originTrainer: save.trainerName,
        shinyOdds: shinyOddsFor(save.shinyOdds),
        growthRate: growth?.growthRate[gameDex.species.get(id).num]
      })
      if (!mon) return 2
      perfectShiny(mon, getRun().shinyPerfectIvs)
      const inParty = save.party.length < 6
      addCaptured(save, mon, 'gift')
      noteShinyGift(save, mon) // dex Shiny
      await writeSave(save)
      return inParty ? 0 : 1
    }
    case 'giveegg': { // oeuf offert (Vermilava : Qulbutoké) : niveau 5, cycles d'éclosion de la ROM
      const num = randomStatic(a[0])
      const id = speciesOf(num)
      if (!id) return 2
      const growth = await loadGrowth()
      const mon = await createWithMoves(id, 5, {
        originTrainer: save.trainerName,
        shinyOdds: shinyOddsFor(save.shinyOdds),
        growthRate: growth?.growthRate[gameDex.species.get(id).num]
      })
      if (!mon) return 2
      perfectShiny(mon, getRun().shinyPerfectIvs)
      mon.egg = growth?.eggCycles?.[gameDex.species.get(id).num] || 20
      const inParty = save.party.length < 6
      addCaptured(save, mon, 'gift')
      await writeSave(save)
      return inParty ? 0 : 1
    }
    case 'finditem': // Random : objet d'une Ball au sol (a = [script, objet d'origine])
      return randomFieldItem(a[0], a[1])
    case 'berry': return sinnohBerryOp(a) // Platine : plants de baies
    case 'journal': return journalStory(a) // Platine : Journal
    case 'toughword': return toughWordOp(a) // Platine : mots à la mode
    case 'additem': {
      const k = itemKey(a[0])
      save.items[k] = (save.items[k] ?? 0) + Math.max(1, a[1])
      await writeSave(save)
      return 1
    }
    case 'removeitem': {
      const k = itemKey(a[0])
      if ((save.items[k] ?? 0) < a[1]) return 0
      save.items[k] -= a[1]
      if (save.items[k] <= 0) delete save.items[k]
      await writeSave(save)
      return 1
    }
    case 'checkitem':
      return (save.items[itemKey(a[0])] ?? 0) >= Math.max(1, a[1]) ? 1 : 0
    // Poudre Baies (Pot Poudre) et Croque-Baies (renderer berryPowderHost)
    case 'hasberry':
      return hasBerry(save) ? 1 : 0
    case 'powder':
      return save.berryPowder ?? 0
    case 'takepowder': {
      const left = takePowder(save.berryPowder ?? 0, a[0])
      if (left === null) return 0
      save.berryPowder = left
      await writeSave(save)
      return 1
    }
    case 'crushrecord':
      return save.berryCrushRecords?.[a[0]] ?? 0
    case 'countitem':
      return save.items[itemKey(a[0])] ?? 0
    case 'hasheld':
      return save.party.some((p) => p.heldItem === itemKey(a[0])) ? 1 : 0
    case 'partyspecies': { // numéro national de la case (0 : rien)
      const p = save.party[a[0]]
      return p ? gameDex.species.get(p.species).num : 0
    }
    case 'partymoveat': { // numéro de l'attaque a[1] de la case a[0]
      const move = save.party[a[0]]?.moves[a[1]]
      return move ? gameDex.moves.get(move).num : 0
    }
    case 'checkitemtype': {
      const key = itemKey(a[0])
      const n = BALLS.indexOf(key) >= 0 ? BALLS.indexOf(key) + 1 : a[0]
      return (await loadGameNames())?.itemPockets?.[n] ?? 1
    }
    case 'checkitemspace':
      return 1
    case 'setrespawn':
      save.respawn = a[0]
      await writeSave(save)
      return 1
    case 'addmoney':
      save.money += a[0]
      await writeSave(save)
      return 1
    case 'removemoney':
      save.money = Math.max(0, save.money - a[0])
      await writeSave(save)
      return 1
    case 'checkmoney':
      return save.money >= a[0] ? 1 : 0
    case 'adddecoration': // AddDecoration : 1 = ajoutée, 0 = trop nombreuses
      return (await giveDecor(a[0])) ? 1 : 0
    case 'checkdecor': // dans notre table Émeraude la commande 0x4e (checkdecorspace, la seule utilisée par les scripts) porte ce nom : 1 = il reste de la place
      return (await decorRoom(a[0])) ? 1 : 0
    case 'blenderrecord': // ShowBerryBlenderRecordWindow : record de la case a[0]
      return save.blenderRecords?.[a[0]] ?? 0
    case 'checkcoins':
      return save.coins ?? 0
    case 'addcoins': // AddCoins : refusé au-delà de 9999 (MAX_COINS, voir romEmerald.test : 9950 = 9999 + 1 - 50 dans le script)
      if ((save.coins ?? 0) + a[0] > (isSinnoh() ? COIN_MAX : MAX_COINS)) return 1 // DS : 50 000
      save.coins = (save.coins ?? 0) + a[0]
      await writeSave(save)
      return 0
    case 'removecoins':
      if ((save.coins ?? 0) < a[0]) return 1
      save.coins = (save.coins ?? 0) - a[0]
      await writeSave(save)
      return 0
    case 'getpartysize':
      return save.party.length
    case 'checkpartymove': {
      const move = gameDex.moves.all().find((m) => m.num === a[0])
      const at = move ? save.party.findIndex((p) => p.egg === undefined && p.moves.includes(move.id)) : -1
      return at >= 0 ? at : 6 // indice dans l'équipe, 6 = personne (les scripts comparent avec 6)
    }
    case 'sinnohalive':
      return save.party.filter((p, i) => i !== a[0] && p.egg === undefined && p.currentHp > 0).length
    case 'sinnohfirst': // place du premier monstre qui n’est pas un œuf
      return Math.max(0, save.party.findIndex((p) => p.egg === undefined))
    case 'sinnohhas':
      return save.party.some((p) => p.egg === undefined && Dex.species.get(p.species).num === a[0]) ? 1 : 0
    case 'sinnohseen':
      return save.dex.seen.length
    case 'sinnohspecies': {
      const mon = save.party[a[0]]
      return mon && mon.egg === undefined ? Dex.species.get(mon.species).num : 0
    }
    case 'sinnohally': // combat à deux : partenaire du prochain combat de dresseur
      setSinnohAlly(a[0])
      return 1
    default:
      return (await sinnohParkService(op, a, save)) ?? (await underService(op, a, save)) ?? dsPhotoService(op, a, save) ?? (await dsPhotoGiftService(op, a, save)) ?? (await marshService(op, a, save, sinnohGirl())) ?? (await unysStory(op, a, save)) ?? sealService(op, a, save) ?? (await poffinService(op, a, save)) ?? (await fashionService(op, a, save)) ?? (await sinnohService(op, a, save)) ?? (await sinnohExtrasService(op, a, save)) ?? (await sinnohGiftService(op, a, save)) ?? (await johtoPeopleService(op, a, save)) ?? (await johtoStoryService(op, a, save)) ?? (await johtoFolkService(op, a, save)) ?? (await johtoAthlonService(op, a, save)) ?? (await johtoJuiceService(op, a, save)) ?? (await johtoTallyService(op, a, save, sinnohGirl())) ?? (await johtoTrialsService(op, a, save)) ??(await johtoSafariService(op, a, save)) ?? (await sinnohLegendService(op, a, save)) ?? (await sinnohVoyageService(op, a)) ?? (await sizeOp(op, a)) ?? 0
  }
}
