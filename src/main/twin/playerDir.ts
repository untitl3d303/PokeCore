// Où sont rangés les fichiers du joueur de ce programme. Le joueur principal garde ses fichiers à leur place habituelle.
//   partie 2 du même joueur (Solo x2) : partie2/      ses sauvegardes et son PC général sont ceux du joueur principal
//   invité (Duo)                      : invites/<n>/  tout est à lui, sauf s'il joue une sauvegarde prêtée
// Les ROM, leur cache, la langue et le moteur graphique restent communs (app.getPath('userData')).
import { app } from 'electron'
import { join } from 'path'
import { validSaveId } from '@shared/twin'

export type Player = { kind: 'main' } | { kind: 'solo' } | { kind: 'guest'; id: string; lend?: boolean }

export const validGuest = validSaveId
export const guestsDir = (): string => join(app.getPath('userData'), 'invites')
export const soloDir = (): string => join(app.getPath('userData'), 'partie2')

let player: Player = { kind: 'main' }
export function setPlayer(p: Player): void {
  if (p.kind === 'guest' && !validGuest(p.id)) throw new Error('invité inconnu')
  player = p
}

// Profil, amis, parties multi, réglages de la partie.
export function playerDir(): string {
  if (player.kind === 'solo') return soloDir()
  if (player.kind === 'guest') return join(guestsDir(), player.id)
  return app.getPath('userData')
}

// Sauvegardes et PC général de la partie jouée.
export function savesDir(): string {
  const mine = player.kind === 'guest' && !player.lend
  return join(mine ? playerDir() : app.getPath('userData'), 'pokecoop-save')
}
export const guestSavesDir = (id: string): string => join(guestsDir(), id, 'pokecoop-save')

// Règles de la partie. Sauvegarde prêtée : à part, pour que l'invité retrouve les siennes dans ses parties.
export const runFile = (): string => join(playerDir(), player.kind === 'guest' && player.lend ? 'run-prete.json' : 'run.json')

// Équipes de l'Arène : celles du joueur, même s'il joue une sauvegarde prêtée.
export function ownSavesDir(): string {
  return join(player.kind === 'guest' ? playerDir() : app.getPath('userData'), 'pokecoop-save')
}
