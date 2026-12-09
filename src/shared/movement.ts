// Mouvements scriptés des personnages (applymovement) : octets de la ROM -> actions.
// Numérotation vérifiée sur la ROM FR : marche 0x10-0x13, « faire face » 0x2D-0x30, rendre invisible 0x60,
// bulle « ! » 0x62 (la série numérote 4 actions de plus après 0x30 : courants d'eau absents de FR/LG),
// rocher brisé 0x68 et arbre coupé 0x69 (scripts d'Éclate-Roc et de Coupe de la ROM FR).

export type Dir = 'down' | 'up' | 'left' | 'right'
const DIRS: Dir[] = ['down', 'up', 'left', 'right']

export type MoveAct =
  | { k: 'face'; d: Dir }
  | { k: 'walk'; d: Dir; frames: number } // une case en `frames` images (60 par seconde)
  | { k: 'inplace'; d: Dir; frames: number } // pas sur place (se retourne en marchant)
  | { k: 'jump'; d: Dir; tiles: number }
  | { k: 'jumpInPlace'; d: Dir }
  | { k: 'delay'; frames: number }
  | { k: 'facePlayer' }
  | { k: 'faceAway' }
  | { k: 'lock'; on: boolean }
  | { k: 'visible'; on: boolean }
  | { k: 'emote'; e: 'exclamation' | 'question' | 'x' | 'doubleExclamation' | 'smile' }
  | { k: 'obstacle'; kind: 'smash' | 'cut' } // animation de l'objet : rocher qui se brise, arbre qui tombe
  | { k: 'ignore'; code: number } // action sans effet visible ici (priorité, animation...)

// Images par case selon la vitesse (reconstituées : le jeu les calcule dans du code compilé).
const SLOWER = 32
const SLOW = 24
const NORMAL = 16
const FAST = 8
const FASTER = 5

export function decodeMovement(code: number): MoveAct | null {
  const quad = (base: number, make: (d: Dir) => MoveAct): MoveAct | null =>
    code >= base && code < base + 4 ? make(DIRS[code - base]) : null
  return (
    quad(0x00, (d) => ({ k: 'face', d })) ??
    quad(0x04, (d) => ({ k: 'face', d })) ??
    quad(0x08, (d) => ({ k: 'walk', d, frames: SLOWER })) ??
    quad(0x0c, (d) => ({ k: 'walk', d, frames: SLOW })) ??
    quad(0x10, (d) => ({ k: 'walk', d, frames: NORMAL })) ??
    quad(0x14, (d) => ({ k: 'jump', d, tiles: 2 })) ??
    (code >= 0x18 && code <= 0x1c ? { k: 'delay', frames: 1 << (code - 0x18) } : null) ??
    quad(0x1d, (d) => ({ k: 'walk', d, frames: FAST })) ??
    quad(0x21, (d) => ({ k: 'inplace', d, frames: SLOWER })) ??
    quad(0x25, (d) => ({ k: 'inplace', d, frames: NORMAL })) ??
    quad(0x29, (d) => ({ k: 'inplace', d, frames: FAST })) ??
    quad(0x2d, (d) => ({ k: 'inplace', d, frames: FASTER })) ??
    quad(0x31, (d) => ({ k: 'walk', d, frames: FASTER })) ??
    quad(0x35, (d) => ({ k: 'walk', d, frames: FAST })) ?? // glisse
    quad(0x39, (d) => ({ k: 'walk', d, frames: FAST })) ?? // course du joueur
    quad(0x3d, (d) => ({ k: 'walk', d, frames: FAST })) ??
    (code === 0x41 ? { k: 'ignore', code } : null) ??
    quad(0x42, (d) => ({ k: 'jump', d, tiles: 1 })) ??
    quad(0x46, (d) => ({ k: 'jump', d, tiles: 1 })) ??
    (code === 0x4a ? { k: 'facePlayer' } : null) ??
    (code === 0x4b ? { k: 'faceAway' } : null) ??
    (code === 0x4c ? { k: 'lock', on: true } : null) ??
    (code === 0x4d ? { k: 'lock', on: false } : null) ??
    quad(0x4e, (d) => ({ k: 'jump', d, tiles: 1 })) ??
    quad(0x52, (d) => ({ k: 'jumpInPlace', d })) ??
    (code >= 0x56 && code <= 0x59 ? { k: 'jumpInPlace', d: 'down' } : null) ??
    (code === 0x5a ? { k: 'ignore', code } : null) ??
    (code === 0x60 ? { k: 'visible', on: false } : null) ??
    (code === 0x61 ? { k: 'visible', on: true } : null) ??
    (code === 0x62 ? { k: 'emote', e: 'exclamation' } : null) ??
    (code === 0x63 ? { k: 'emote', e: 'question' } : null) ??
    (code === 0x64 ? { k: 'emote', e: 'x' } : null) ??
    (code === 0x65 ? { k: 'emote', e: 'doubleExclamation' } : null) ??
    (code === 0x66 ? { k: 'emote', e: 'smile' } : null) ??
    (code === 0x68 ? { k: 'obstacle', kind: 'smash' } : null) ??
    (code === 0x69 ? { k: 'obstacle', kind: 'cut' } : null) ??
    (code >= 0x5b && code <= 0x6f ? { k: 'ignore', code } : null)
  )
}

export function decodeMovements(bytes: number[]): MoveAct[] {
  const out: MoveAct[] = []
  for (const b of bytes) {
    if (b === 0xfe) break
    const a = decodeMovement(b)
    if (a) out.push(a)
  }
  return out
}
