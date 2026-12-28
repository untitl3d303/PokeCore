// Invités du mode 2J scindé : un profil complet chacun (nom, nom en ligne, couleur, skins), gardé dans invites/<n>/profile.json.
// Ses sauvegardes, son PC général et ses amis sont rangés à côté (playerDir.ts).
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import type { Guest, GuestInput } from '@shared/twin'
import { cleanProfile, getProfile, type Profile } from '../profileStore'
import { guestsDir, soloDir, validGuest } from './playerDir'

const fileIn = (dir: string): string => join(dir, 'profile.json')

function read(dir: string): Profile | null {
  try {
    return cleanProfile(JSON.parse(readFileSync(fileIn(dir), 'utf-8')))
  } catch {
    return null
  }
}

function write(dir: string, p: Profile): void {
  mkdirSync(dir, { recursive: true })
  writeFileSync(fileIn(dir), JSON.stringify(p, null, 2), 'utf-8')
}

const view = (id: string, p: Profile): Guest => ({ id, trainerName: p.trainerName, username: p.username, skins: p.skins, nameColor: p.nameColor })

export function listGuests(): Guest[] {
  if (!existsSync(guestsDir())) return []
  return readdirSync(guestsDir())
    .filter(validGuest)
    .sort((a, b) => Number(a) - Number(b))
    .flatMap((id) => {
      const p = read(join(guestsDir(), id))
      return p ? [view(id, p)] : []
    })
}

// Deux joueurs du même nom ne peuvent pas être dans un salon : aucun nom déjà pris sur ce PC.
function freeName(wanted: string): string {
  const used = new Set([getProfile().username, read(soloDir())?.username, ...listGuests().map((g) => g.username)])
  let name = wanted
  while (!name || used.has(name)) name = 'joueur' + Math.random().toString(36).slice(2, 7).padEnd(5, '0')
  return name
}

export function createGuest(input: GuestInput): Guest {
  let n = Date.now()
  while (existsSync(join(guestsDir(), String(n)))) n++
  const id = String(n)
  const p = cleanProfile({ ...input })
  p.username = freeName(p.username)
  write(join(guestsDir(), id), p)
  return view(id, p)
}

// Le nom en ligne ne change plus après la création, comme pour le joueur principal.
export function updateGuest(id: string, input: GuestInput): Guest | null {
  if (!validGuest(id)) return null
  const dir = join(guestsDir(), id)
  const cur = read(dir)
  if (!cur) return null
  const p = cleanProfile({ ...cur, ...input, trainerName: input.trainerName?.trim() ? input.trainerName : cur.trainerName, username: cur.username })
  write(dir, p)
  return view(id, p)
}

// Tout le dossier de l'invité part à la corbeille de Windows (ses sauvegardes aussi) : une erreur se rattrape.
export async function deleteGuest(id: string, trash: (path: string) => Promise<void>): Promise<boolean> {
  const dir = join(guestsDir(), id)
  if (!validGuest(id) || !existsSync(dir)) return false
  await trash(dir)
  return true
}

// Le serveur de rencontre et le relais se règlent pour ce PC : l'invité prend ceux du joueur principal.
export function syncGuestBroker(id: string): void {
  const dir = join(guestsDir(), id), p = read(dir)
  if (p) write(dir, { ...p, broker: getProfile().broker })
}

// Solo x2 : la deuxième partie a le nom, le skin et la couleur du joueur principal, mais son propre nom en ligne.
export function syncSoloProfile(): void {
  const main = getProfile()
  const own = read(soloDir())?.username
  write(soloDir(), { ...main, username: own || freeName('') })
}
