import { readFile } from 'fs/promises'
import { join } from 'path'
import { extractTrainerPics } from './gbaTrainerPics'
import { activeReader } from './romSpecials'
import { cacheDirFor } from './mapCache'
import { activeRom } from './romStore'
import type { BattleMusic } from './gbaBattleMusic'
import { loadSave } from './saveStore'
import { isSinnoh, isUnys, sinnohGirl } from './sinnohPlay'
import { unysRom } from './unysData'
import { unysAllyBack } from './unysAlly'
import { unysHeroBack, unysTrainerId, unysTrainerPic } from './unysTrainers'
import { sinnohHeroBack } from './source/platineImages'
import { mugshotIndex, type MugshotMeta } from '@shared/mugshot'
import type { BattleTransitionInfo, MugshotView } from '@shared/api'
import { teamTransition } from '@shared/battleTransition'
import type { TransitionMeta } from '@shared/transitionFrames'
import { TENT_TRAINER, tentOpponent } from './battleTent'
import { TENT_PARTNER, TENT_TRAINER_B } from '@shared/battleTent'
import { hillTrainerOf } from '@shared/trainerHill'
import { hillOpponent } from './trainerHill'
import { towerTrainerOf } from '@shared/trainerTower'
import { SB_TRAINER } from '@shared/secretBaseBattle'
import { sbFoeLook } from './sbBattle'
import { loadTower, towerFoe } from './trainerTower'

// Dos du joueur (bande de 5 cadres 320x64, PNG en base64) selon le genre choisi dans l'intro ; null si absent.
// who : dos d'un partenaire (Émeraude : Timmy pour la capture guidée, Pierre) au lieu du joueur.
export async function getPlayerBack(who?: 'wally' | 'steven'): Promise<string | null> {
  if (isUnys() && !who) {
    const unys = await unysRom()
    return unys ? unysHeroBack(unys, sinnohGirl()) : null
  }
  if (isUnys() && who === 'steven') return unysAllyBack() // partenaire du combat à deux
  if (isSinnoh() && !who) return sinnohHeroBack() // vue de dos de la ROM Platine
  const rom = await activeRom()
  if (!rom) return null
  try {
    if (who) return (await readFile(join(cacheDirFor(rom.sha1), `${who}-back.png`))).toString('base64')
    const gender = (await loadSave()).intro?.gender === 1 ? 1 : 0
    return (await readFile(join(cacheDirFor(rom.sha1), `player-back-${gender}.png`))).toString('base64')
  } catch {
    return null
  }
}

// Image de dresseur numéro pic : cache, sinon (classe qu'aucun dresseur ordinaire n'utilise : Tour des Dresseurs, Dôme) lue dans la ROM
export async function picImage(dir: string, pic: number): Promise<string | null> {
  const cached = await readFile(join(dir, `tp-${pic}.png`)).catch(() => null)
  if (cached) return cached.toString('base64')
  const r = await activeReader()
  return (r && extractTrainerPics(r, [pic])[0]?.data.toString('base64')) || null
}

// Image du dresseur adverse (PNG en base64), lue dans le cache de l'utilisateur ; null si elle n'existe pas.
export async function getTrainerPic(trainerId: number): Promise<string | null> {
  const unys = unysTrainerId(trainerId)
  if (unys !== null) {
    const ds = await unysRom()
    return ds ? unysTrainerPic(ds, unys) : null
  }
  const rom = await activeRom()
  if (!rom || !Number.isInteger(trainerId) || trainerId < 0) return null
  const dir = cacheDirFor(rom.sha1)
  try {
    const table = JSON.parse(await readFile(join(dir, 'trainers.json'), 'utf-8')) as { pic: number }[]
    const pic = trainerId === SB_TRAINER ? (await sbFoeLook())?.pic : trainerId === TENT_TRAINER ? (await tentOpponent())?.pic : trainerId === TENT_TRAINER_B || trainerId === TENT_PARTNER ? (await tentOpponent(trainerId === TENT_PARTNER ? 'partner' : 'b'))?.pic : hillTrainerOf(trainerId) ? (await hillOpponent(trainerId))?.pic : towerTrainerOf(trainerId) ? (await towerFoe(trainerId))?.pic : table[trainerId]?.pic
    if (pic === undefined) return null
    return await picImage(dir, pic)
  } catch {
    return null
  }
}

// Musiques d'un dresseur, lues dans le code de la ROM par l'émulateur (src/main/gbaBattleMusic.ts, cache battleMusic.json).
// Repli (vieux cache) : valeurs de Rouge Feu FR (rencontre 0x8080644, combat 0x8043EAC, victoire 0x8015560).
const ENCOUNTER_BY_MUS = [285, 284, 284, 283, 285, 285, 283, 283, 285, 284, 285, 285, 285, 285]
async function loadBattleMusic(sha1: string): Promise<BattleMusic | null> {
  try {
    return JSON.parse(await readFile(join(cacheDirFor(sha1), 'battleMusic.json'), 'utf-8')) as BattleMusic
  } catch {
    return null
  }
}
export async function getTrainerMusic(trainerId: number): Promise<{ encounter: number; battle: number; victory: number } | null> {
  const rom = await activeRom()
  if (!rom || !Number.isInteger(trainerId) || trainerId < 0) return null
  try {
    const table = JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'trainers.json'), 'utf-8')) as { cls: number; mus?: number }[]
    if (towerTrainerOf(trainerId) && (await loadTower())) {
      // Tour des Dresseurs : thèmes de dresseur ordinaires (le jeu lit la fiche 0), rencontre jouée par son script
      return { encounter: ENCOUNTER_BY_MUS[0], battle: 297, victory: 310 }
    }
    if (trainerId === SB_TRAINER || trainerId === TENT_TRAINER || hillTrainerOf(trainerId)) {
      // Tente / Butte : musique d'un dresseur de la ROM de la même classe (le jeu la choisit par classe, GetBattleBGM)
      const o = trainerId === SB_TRAINER ? await sbFoeLook() : trainerId === TENT_TRAINER ? await tentOpponent() : await hillOpponent(trainerId)
      const same = o ? table.findIndex((t) => t.cls === o.cls) : -1
      return same >= 0 ? getTrainerMusic(same) : null
    }
    const cls = table[trainerId]?.cls
    if (cls === undefined) return null
    const m = await loadBattleMusic(rom.sha1)
    const ok = (n: number | undefined): n is number => n !== undefined && n > 0
    const mus = table[trainerId].mus ?? 0
    if (m) {
      const encounter = m.encounter[mus]
      const battle = m.battle[trainerId]
      const victory = m.victory[trainerId]
      if (ok(encounter) && ok(battle) && ok(victory)) return { encounter, battle, victory }
    }
    return {
      encounter: ENCOUNTER_BY_MUS[mus] ?? 285,
      battle: cls === 90 ? 299 : cls === 84 || cls === 87 ? 296 : 297,
      victory: cls === 84 || cls === 90 ? 312 : 310
    }
  } catch {
    return null
  }
}

// Musiques sans dresseur (sauvage, victoire sauvage, capture) ; null = valeurs de Rouge Feu.
export async function getWildMusic(): Promise<{ wild: number; victoryWild: number | null; caught: number | null; songs: number[]; kyogreGroudon?: number; regi?: number } | null> {
  const rom = await activeRom()
  if (!rom) return null
  const m = await loadBattleMusic(rom.sha1)
  if (!m) return null
  // chansons de combat à garder prêtes (préchargées, jamais chassées du cache audio)
  const songs = [...new Set([m.wild, m.victoryWild, m.caught, ...m.battle, ...m.victory, ...m.encounter, m.kyogreGroudon, m.regi].filter((n): n is number => typeof n === 'number' && n > 0))]
  return { wild: m.wild, victoryWild: m.victoryWild, caught: m.caught, songs, kyogreGroudon: m.kyogreGroudon, regi: m.regi }
}

// Transitions de dresseur : réglages et images lus dans la ROM (cache), et logo de Team du dresseur (Émeraude).
export async function getTransitionArt(trainerId: number | null): Promise<Pick<BattleTransitionInfo, 'team' | 'art'>> {
  const rom = await activeRom()
  if (!rom) return {}
  const dir = cacheDirFor(rom.sha1)
  try {
    const meta = JSON.parse(await readFile(join(dir, 'transition.json'), 'utf-8')) as TransitionMeta
    const pics: Record<string, string> = {}
    for (const n of ['bigball', 'ball', 'grid', ...(meta.teams ? ['aqua', 'magma'] : [])]) pics[n] = (await readFile(join(dir, `tr-${n}.png`))).toString('base64')
    let team: BattleTransitionInfo['team'] = null
    if (meta.teams && trainerId !== null) {
      const table = JSON.parse(await readFile(join(dir, 'trainers.json'), 'utf-8')) as { cls: number }[]
      team = table[trainerId] ? teamTransition(table[trainerId].cls) : null
    }
    return { team, art: { meta, pics } }
  } catch {
    return {} // vieux cache : dessins de secours
  }
}

// Transition « portrait » (Conseil 4 / Champion) : bandes, portrait de l'adversaire et du joueur, lus dans le cache.
export async function getMugshot(trainerId: number): Promise<MugshotView | null> {
  const rom = await activeRom()
  if (!rom || !Number.isInteger(trainerId) || trainerId < 0) return null
  const dir = cacheDirFor(rom.sha1)
  try {
    const table = JSON.parse(await readFile(join(dir, 'trainers.json'), 'utf-8')) as { cls: number; pic: number }[]
    const meta = JSON.parse(await readFile(join(dir, 'mugshot.json'), 'utf-8')) as MugshotMeta
    const t = table[trainerId]
    if (!t) return null
    const k = mugshotIndex(t.cls, t.pic, meta.pics, meta.byPic)
    if (k === null) return null
    const gender = (await loadSave()).intro?.gender === 1 ? 1 : 0
    const b64 = async (name: string): Promise<string | null> => readFile(join(dir, name)).then((d) => d.toString('base64')).catch(() => null)
    const bg = await b64(`mugshot-${k}-${gender}.png`)
    if (!bg) return null
    return {
      bg,
      foe: await b64(`tp-${t.pic}.png`),
      player: await b64(`tp-${meta.playerPics[gender]}.png`),
      scale: (meta.scales[k]?.[0] ?? 0x200) / 0x100,
      coord: meta.coords[k] ?? [0, 0],
      se: meta.se
    }
  } catch {
    return null
  }
}
