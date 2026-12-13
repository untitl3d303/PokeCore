import { ipcMain } from 'electron'
import { IPC } from '@shared/api'
import type { BattleResult } from '@shared/battle'
import type { SaveData, StoredMon } from '@shared/mon'
import { shinyHuntOf } from '@shared/rules'
import { chainOdds, chainTier, cleanShinyHuntSave, nextChain, recordShiny, type ChainOutcome, type ShinyHuntRules, type ShinyHuntSave, type ShinyHuntView } from '@shared/shinyHunt'
import { gameDex } from './gameData'
import { getRun } from './runStore'
import { loadSave } from './saveStore'

// Mode Shiny Hunt côté main : chaîne de captures (taux + IV du sauvage) et dex Shiny de la sauvegarde.

// Réglages actifs : mode figé dans la sauvegarde (sinon celui du lanceur), réglages des règles de la partie.
export function activeHunt(save: SaveData): ShinyHuntRules | null {
  const run = getRun()
  return shinyHuntOf({ mode: save.gameMode ?? run.mode, shinyHunt: run.shinyHunt })
}

function state(save: SaveData): ShinyHuntSave {
  return cleanShinyHuntSave(save.shinyHunt)
}

// Rencontre sauvage en cours : espèce, et le sauvage a-t-il fui (Parc Safari) ?
let encounter: { species: string; wildFled: boolean } | null = null

// Cote de Shiny du sauvage qu'on va créer (avant le bonus de proximité). Mémorise l'espèce rencontrée.
export function wildShinyOdds(save: SaveData, species: string, odds: number): number {
  encounter = { species, wildFled: false }
  const hunt = activeHunt(save)
  const chain = state(save).chain
  if (!hunt?.chain || !chain || chain.species !== species) return odds
  return chainOdds(odds, chain.count)
}

// IV parfaits garantis par la chaîne (sur des statistiques tirées au hasard).
export function applyChainIvs(save: SaveData, mon: StoredMon): void {
  const hunt = activeHunt(save)
  const chain = state(save).chain
  if (!hunt?.chain || !hunt.chainIvs || !chain || chain.species !== mon.species) return
  const keys = (Object.keys(mon.ivs) as (keyof StoredMon['ivs'])[]).filter((k) => mon.ivs[k] < 31)
  let n = chainTier(chain.count).ivs - (6 - keys.length)
  while (n > 0 && keys.length > 0) {
    const [k] = keys.splice(Math.floor(Math.random() * keys.length), 1)
    mon.ivs[k] = 31
    n--
  }
}

// Le sauvage du Parc Safari s'enfuit (casse la chaîne de son espèce).
export function noteWildFled(): void {
  if (encounter) encounter.wildFled = true
}

const dexNum = (species: string): number => gameDex.species.get(species).num

// Fin d'un combat sauvage : chaîne + Shiny capturé dans le dex. À appeler une fois, avant l'écriture de la sauvegarde.
export function settleShiny(save: SaveData, result: BattleResult, captured?: StoredMon): void {
  const enc = encounter
  encounter = null
  let s = state(save)
  if (captured?.shiny) s = recordShiny(s, dexNum(captured.species), captured.level, Date.now())
  if (enc && activeHunt(save)?.chain) {
    const outcome: ChainOutcome = result === 'caught' ? 'caught' : result === 'win' ? 'ko' : result === 'lose' ? 'lost' : enc.wildFled ? 'fled' : 'ran'
    s = { ...s, chain: nextChain(s.chain, outcome, captured?.species ?? enc.species) }
  } else if (result === 'lose') s = { ...s, chain: null } // combat de dresseur perdu : la chaîne casse aussi
  save.shinyHunt = s
}

// Un monstre reçu par échange est marqué (playerTrade.ts) ; ancien échange : son journal porte « reçu de … ».
const receivedByTrade = (mon: StoredMon): boolean => !!mon.tradedIn || !!mon.trust?.log.some((e) => e.kind === 'trade' && e.data.startsWith('reçu'))

// Évolution d'un Shiny : la nouvelle espèce compte, sauf s'il a été reçu par échange (anti-triche),
// mais une évolution PAR échange compte pour celui qui le reçoit.
export function noteShinyEvolution(save: SaveData, mon: StoredMon, trade: boolean): void {
  if (!mon.shiny || mon.egg !== undefined) return
  if (!trade && receivedByTrade(mon)) return
  save.shinyHunt = recordShiny(state(save), dexNum(mon.species), mon.level, Date.now(), false)
}

export function registerShinyHuntIpc(): void {
  ipcMain.handle(IPC.shinyHunt, async (): Promise<ShinyHuntView> => {
    const save = await loadSave()
    const rules = activeHunt(save)
    const s = state(save)
    const c = rules?.chain ? s.chain : null
    const base = Math.min(getRun().shinyOdds, save.shinyOdds || getRun().shinyOdds)
    return {
      rules,
      dex: s.dex,
      total: s.total,
      log: s.log,
      chain: c ? { species: c.species, dex: dexNum(c.species), count: c.count, odds: chainOdds(base, c.count) } : null
    }
  })
}
