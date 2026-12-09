import { readFile } from 'fs/promises'
import { join } from 'path'
import { cacheDirFor } from './mapCache'
import { listRoms } from './romStore'
import { loadSave } from './saveStore'
import { mugshotIndex, type MugshotMeta } from '@shared/mugshot'
import type { MugshotView } from '@shared/api'

// Dos du joueur (bande de 5 cadres 320x64, PNG en base64) selon le genre choisi dans l'intro ; null si absent.
export async function getPlayerBack(): Promise<string | null> {
  const rom = (await listRoms()).kanto
  if (!rom) return null
  try {
    const gender = (await loadSave()).intro?.gender === 1 ? 1 : 0
    return (await readFile(join(cacheDirFor(rom.sha1), `player-back-${gender}.png`))).toString('base64')
  } catch {
    return null
  }
}

// Image du dresseur adverse (PNG en base64), lue dans le cache de l'utilisateur ; null si elle n'existe pas.
export async function getTrainerPic(trainerId: number): Promise<string | null> {
  const rom = (await listRoms()).kanto
  if (!rom || !Number.isInteger(trainerId) || trainerId < 0) return null
  const dir = cacheDirFor(rom.sha1)
  try {
    const table = JSON.parse(await readFile(join(dir, 'trainers.json'), 'utf-8')) as { pic: number }[]
    const pic = table[trainerId]?.pic
    if (pic === undefined) return null
    return (await readFile(join(dir, `tp-${pic}.png`))).toString('base64')
  } catch {
    return null
  }
}

// Musiques d'un dresseur, lues dans le code de la ROM FR :
//   rencontre (0x8080644, table de 14 cas indexee par l'octet 2 de la fiche) : 283, 284 ou 285
//   combat    (0x8043EAC) : classes 84 et 87 -> 296 ; classe 90 -> 299 ; les autres -> 297 (sauvage : 298)
//   victoire  (0x8015560) : classes 84 et 90 -> 312 ; les autres -> 310 (sauvage : 311)
const ENCOUNTER_BY_MUS = [285, 284, 284, 283, 285, 285, 283, 283, 285, 284, 285, 285, 285, 285]
export async function getTrainerMusic(trainerId: number): Promise<{ encounter: number; battle: number; victory: number } | null> {
  const rom = (await listRoms()).kanto
  if (!rom || !Number.isInteger(trainerId) || trainerId < 0) return null
  try {
    const table = JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'trainers.json'), 'utf-8')) as { cls: number; mus?: number }[]
    const cls = table[trainerId]?.cls
    if (cls === undefined) return null
    return {
      encounter: ENCOUNTER_BY_MUS[table[trainerId].mus ?? 0] ?? 285,
      battle: cls === 90 ? 299 : cls === 84 || cls === 87 ? 296 : 297,
      victory: cls === 84 || cls === 90 ? 312 : 310
    }
  } catch {
    return null
  }
}

// Transition « portrait » (Conseil 4 / Champion) : bandes, portrait de l'adversaire et du joueur, lus dans le cache.
export async function getMugshot(trainerId: number): Promise<MugshotView | null> {
  const rom = (await listRoms()).kanto
  if (!rom || !Number.isInteger(trainerId) || trainerId < 0) return null
  const dir = cacheDirFor(rom.sha1)
  try {
    const table = JSON.parse(await readFile(join(dir, 'trainers.json'), 'utf-8')) as { cls: number; pic: number }[]
    const meta = JSON.parse(await readFile(join(dir, 'mugshot.json'), 'utf-8')) as MugshotMeta
    const t = table[trainerId]
    if (!t) return null
    const k = mugshotIndex(t.cls, t.pic, meta.pics)
    if (k === null) return null
    const gender = (await loadSave()).intro?.gender === 1 ? 1 : 0
    const b64 = async (name: string): Promise<string | null> => readFile(join(dir, name)).then((d) => d.toString('base64')).catch(() => null)
    const bg = await b64(`mugshot-${k}-${gender}.png`)
    if (!bg) return null
    return {
      bg,
      foe: await b64(`tp-${t.pic}.png`),
      player: await b64(`tp-${meta.playerPics[gender]}.png`),
      coord: meta.coords[k] ?? [0, 0],
      se: meta.se
    }
  } catch {
    return null
  }
}
