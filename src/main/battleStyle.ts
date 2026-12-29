// Le style des combats du moment (shared/battleStyle), vu du processus principal : ROM présentes, jeu joué, générations.
import { denial, resolveBattle, screenStyle, BATTLE_STYLES, type BattleChoice, type BattleStyle, type BattleStyleView, type GameId, type ResolvedBattle } from '@shared/battleStyle'
import { dsTitle } from '@shared/dsRom'
import { GEN7_PLAYABLE } from '@shared/gen7Gate'
import { tr } from '@shared/lang/tr'
import { highestGen } from '@shared/randomizer/gens'
import { ultraTitle } from '@shared/ultraRom'
import { locateUltraSun } from './n3ds/dexRom'
import { ultraPresent } from './n3ds/ultraStore'
import { battleSetting, dsView } from './nds/dsStore'
import { getActiveRegion, listRoms } from './romStore'
import { activeRandom } from './saveStore'
import { isJohto, isSinnoh, isUnys } from './sinnohPlay'
import { syncUltra } from './ultraSync'

/** la ROM Ultra-Soleil ou Ultra-Lune est là et la fonction est ouverte */
export const ultraSunReady = (): boolean => GEN7_PLAYABLE && locateUltraSun().path !== null

export const gameRegion = (): GameId => (isUnys() ? 'unys' : isJohto() ? 'johto' : isSinnoh() ? 'sinnoh' : getActiveRegion())

export interface BattleStyleState {
  region: GameId
  choice: BattleChoice
  topGen: number
  has: Record<BattleStyle, boolean>
  resolved: ResolvedBattle
}

export async function battleState(): Promise<BattleStyleState> {
  await syncUltra()
  const roms = await listRoms()
  const has = {
    kanto: !!roms.kanto,
    hoenn: !!roms.hoenn,
    sinnoh: !!roms.sinnoh,
    johto: !!roms.johto,
    unys: (await dsView()).status === 'ok',
    ultra: ultraSunReady()
  }
  const region = gameRegion()
  const choice = await battleSetting()
  const topGen = highestGen(activeRandom())
  return { region, choice, topGen, has, resolved: resolveBattle({ region, topGen, has, choice }) }
}

/** Le style que l'écran 2D doit demander ; undefined = l'affichage habituel du jeu joué. */
export async function screenBattleStyle(pvp: boolean): Promise<Exclude<BattleStyle, 'ultra'> | undefined> {
  const s = await battleState()
  return screenStyle(s.resolved, { region: s.region, choice: s.choice, pvp })
}

export async function battleStyleView(): Promise<BattleStyleView> {
  const s = await battleState()
  const roms = await listRoms()
  const ds = await dsView()
  const kanto = roms.kanto?.gameCode.startsWith('BPG') ? tr('Vert Feuille', 'LeafGreen') : tr('Rouge Feu', 'FireRed')
  const titles: Record<BattleStyle, string> = {
    kanto,
    hoenn: tr('Émeraude', 'Emerald'),
    sinnoh: tr('Platine', 'Platinum'),
    johto: roms.johto?.gameCode.startsWith('IPG') ? 'SoulSilver' : 'HeartGold',
    unys: (ds.code && dsTitle(ds.code)?.replace(/(^Version | Version$)/, '')) || tr('Blanc 2', 'White 2'),
    ultra: ultraTitle(ultraPresent()?.code)
  }
  const shown = BATTLE_STYLES.filter((id) => id !== 'ultra' || GEN7_PLAYABLE)
  return {
    choice: s.choice,
    auto: resolveBattle({ region: s.region, topGen: s.topGen, has: s.has, choice: 'auto' }).style,
    options: shown.map((id) => ({ id, title: titles[id], denied: denial(id, s.has, s.topGen) }))
  }
}
