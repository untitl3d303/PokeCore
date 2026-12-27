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
  | { k: 'jump'; d: Dir; tiles: number; frames?: number } // frames : durée propre aux scripts DS
  | { k: 'jumpInPlace'; d: Dir; frames?: number }
  | { k: 'delay'; frames: number }
  | { k: 'facePlayer' }
  | { k: 'bow' } // révérence (infirmière des Centres DS)
  | { k: 'faceAway' }
  | { k: 'lock'; on: boolean }
  | { k: 'visible'; on: boolean }
  | { k: 'place'; side: Dir | null; d: Dir } // créature qui suit : posée à côté du joueur (null : sur lui)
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
    (code === 0x5b ? { k: 'bow' } : null) ?? // révérence de l'infirmière (scripts d'Émeraude et de Rouge Feu)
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

// Action propre aux scripts DS, hors des numéros des ROM GBA
export const DS_BOW = 0x200

// Scripts DS : octet du moteur, suivi de la durée réelle de l'action (images à 60 par seconde) et de la longueur d'un saut
export const dsTimed = (byte: number, frames: number, tiles = 0): number => byte | (frames << 12) | (tiles << 24)
function decodeTimed(code: number): MoveAct | null {
  const a = decodeMovement(code & 0xfff)
  const frames = (code >> 12) & 0xfff
  const tiles = code >> 24
  if (a?.k === 'walk' || a?.k === 'inplace' || a?.k === 'delay' || a?.k === 'jumpInPlace') return { ...a, frames }
  if (a?.k === 'jump') return { ...a, frames, tiles: tiles || a.tiles }
  return a
}

export function decodeMovements(bytes: number[]): MoveAct[] {
  const out: MoveAct[] = []
  for (const b of bytes) {
    if (b === 0xfe) break
    if (b === DS_BOW) {
      out.push({ k: 'bow' })
      continue
    }
    if (b >= 0x1000) {
      const a = decodeTimed(b)
      if (a) out.push(a)
    } else if (b >= EM_MOVE_ONLY) out.push(...decodeEmeraldOnly(b - EM_MOVE_ONLY))
    else {
      const a = decodeMovement(b)
      if (a) out.push(a)
    }
  }
  return out
}

// Émeraude : mêmes actions que Rouge Feu, numérotées autrement (Rouge Feu en a de plus : se tourner vite, marche
// plus lente, course lente). Les octets sont ramenés aux numéros Rouge Feu à l'extraction des scripts ; les actions
// propres à Émeraude (marche en diagonale, Vélo Cross, lévitation, reflets) gardent leur numéro + EM_MOVE_ONLY.
// Correspondance par nom d'action dans la série, octets vus dans les scripts de la ROM (scripts/emSweep.test.ts).
export const EM_MOVE_ONLY = 0x100
// [premier code Émeraude, dernier, premier code Rouge Feu]
const EM_RANGES: [number, number, number][] = [
  [0x00, 0x03, 0x00], // se tourner
  [0x04, 0x07, 0x0c], // marche lente
  [0x08, 0x0b, 0x10], // marche
  [0x0c, 0x0f, 0x14], // saut de 2 cases
  [0x10, 0x14, 0x18], // attentes 1 à 16 images
  [0x15, 0x18, 0x1d], // marche rapide
  [0x19, 0x28, 0x21], // pas sur place : lent, normal, rapide, très rapide
  [0x29, 0x2c, 0x31], // courant d'eau
  [0x2d, 0x30, 0x35], // marche très rapide
  [0x31, 0x34, 0x39], // glissade
  [0x35, 0x38, 0x3d], // course du joueur
  [0x39, 0x57, 0x45], // animation, saut spécial, face au joueur, sauts, visible/invisible, bulles « ! » « ? »
  [0x59, 0x5b, 0x67], // dresseur révélé, Éclate-Roc, Coupe (Rouge Feu a trois bulles de plus avant)
  [0x5c, 0x5f, 0x6a], // priorité, animation affine
  [0x64, 0x8b, 0x70] // Vélo Cross (0x62 / 0x63 : marche affine vers le bas, gardée à part ci-dessous)
]
const EM_HEART = 0x58 // bulle cœur : la bulle « sourire » de Rouge Feu (dessinée en cœur)

export function movesFromEmerald(bytes: number[]): number[] {
  return bytes.map((b) => {
    if (b === EM_HEART) return 0x66
    const r = EM_RANGES.find(([lo, hi]) => b >= lo && b <= hi)
    return r ? r[2] + b - r[0] : EM_MOVE_ONLY + b
  })
}

const DIAG: [Dir, Dir][] = [['up', 'left'], ['up', 'right'], ['down', 'left'], ['down', 'right']]
function decodeEmeraldOnly(code: number): MoveAct[] {
  // marche en diagonale (normale 0x8C-0x8F, lente 0x90-0x93) : deux demi-pas, le personnage regarde de côté
  if (code >= 0x8c && code <= 0x93) {
    const [v, h] = DIAG[(code - 0x8c) % 4]
    const frames = (code < 0x90 ? NORMAL : SLOW) / 2
    return [{ k: 'walk', d: v, frames }, { k: 'walk', d: h, frames }]
  }
  if (code === 0x62 || code === 0x63) return [{ k: 'walk', d: 'down', frames: NORMAL }] // marche vers le bas (grottes Marine / Terra : le joueur avance vraiment)
  if (code === 0x96) return [{ k: 'walk', d: 'left', frames: NORMAL }] // marche affine (Abysse)
  if (code === 0x97) return [{ k: 'walk', d: 'right', frames: NORMAL }]
  return [{ k: 'ignore', code: EM_MOVE_ONLY + code }] // reflets, lévitation, envol, huit, verrou d'animation
}
