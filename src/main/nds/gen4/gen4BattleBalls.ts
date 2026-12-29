// Balls de combat de Platine : images de chaque Ball, particules, mouvements de chute et de secousse
// (lus dans le code de la ROM, trouvés par leur forme) et bruitages (par leur nom dans l'archive son).
import type { NdsRom } from '../ndsRom'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { openSdat } from '../sdat'
import type { G4BallData, G4BallMotion, G4BallSounds } from '../../../shared/gen4Effect/ball'
import { sheetOf } from './gen4MoveGfx'
import { isHgss } from '../hgss/hgssRom'
import { hgssBallFiles } from '../hgss/hgssBalls'

/** Rang de l'image de chaque Ball, par numéro d'objet (1 Master ... 16 Mémoire). */
const IMAGE: Record<number, number> = { 1: 1, 2: 2, 3: 3, 4: 0, 5: 4, 6: 5, 7: 6, 8: 7, 9: 8, 10: 9, 11: 10, 12: 11, 13: 13, 14: 14, 15: 12, 16: 15 }

export const BALL_ITEMS = Object.keys(IMAGE).map(Number)

const rows = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i))

/** Chute : 20 lignes (0 ou 1, déplacement vertical, pose) puis la ligne de fin. */
function fallAt(b: Buffer, o: number): G4BallMotion['fall'] | null {
  const at = (i: number, k: number): number => b.readInt16LE(o + i * 6 + k * 2)
  if (at(20, 0) !== 255 || at(20, 1) !== 255) return null
  let moved = 0
  for (let i = 0; i < 20; i++) {
    if (at(i, 0) >>> 0 > 1 || Math.abs(at(i, 1)) > 16 || at(i, 2) < 0 || at(i, 2) > 9) return null
    if (at(i, 1)) moved++
  }
  return moved >= 14 ? rows(20, (i) => ({ dy: at(i, 1), cell: at(i, 2) })) : null
}

/** Secousses : trois lignes de 12 petits pas de somme nulle, closes par 255. */
function shakesAt(b: Buffer, o: number): number[][] | null {
  const out: number[][] = []
  for (let r = 0; r < 3; r++) {
    const row = rows(12, (i) => b.readInt16LE(o + r * 24 + i * 2))
    const end = row.indexOf(255)
    const steps = row.slice(0, end)
    if (end < 4 || steps.some((v) => Math.abs(v) > 4) || !steps.some((v) => v) || steps.reduce((a, v) => a + v, 0)) return null
    out.push(steps)
  }
  return out
}

const motions = new WeakMap<NdsRom, G4BallMotion>()
export function ballMotion(rom: NdsRom): G4BallMotion {
  let m = motions.get(rom)
  if (m) return m
  let fall: G4BallMotion['fall'] | null = null
  let shakes: number[][] | null = null
  for (let id = 0; id < overlayCount(rom) && (!fall || !shakes); id++) {
    const b = readOverlay(rom, id)
    for (let o = 0; o + 126 <= b.length && (!fall || !shakes); o += 2) {
      fall ??= fallAt(b, o)
      shakes ??= shakesAt(b, o)
    }
  }
  if (!fall || !shakes) throw new Error('mouvements de Ball introuvables')
  motions.set(rom, (m = { fall, shakes }))
  return m
}

// Couleurs des Balls : 17 teintes BGR555 (rang = numéro d'objet, 0 = aucune), toutes claires et différentes,
// dans le code du combat.
function colorsAt(b: Buffer, o: number): number[] | null {
  if (b.readUInt16LE(o)) return null
  const out = [0]
  for (let i = 1; i <= 16; i++) {
    const v = b.readUInt16LE(o + i * 2)
    const c = [v & 31, (v >> 5) & 31, (v >> 10) & 31]
    if (v >= 0x8000 || Math.min(...c) < 5 || Math.max(...c) < 17 || out.includes(v)) return null
    out.push(v)
  }
  return out
}

const colors = new WeakMap<NdsRom, number[]>()
export function ballColors(rom: NdsRom): number[] {
  let c = colors.get(rom) ?? null
  if (c) return c
  for (let id = 0; id < overlayCount(rom) && !c; id++) {
    const b = readOverlay(rom, id)
    for (let o = 0; o + 34 <= b.length && !c; o += 2) c = colorsAt(b, o)
  }
  if (!c) throw new Error('couleurs de Ball introuvables')
  colors.set(rom, c)
  return c
}

const SOUNDS: Record<keyof G4BallSounds, string> = {
  throw: 'NAGERU', open: 'BOWA2', bounce1: 'KON', bounce2: 'KON2', bounce3: 'KON3', bounce4: 'KON4',
  shake: 'BOWA', caught: 'GETTING', escape: 'BOWA4'
}

export function ballSounds(rom: NdsRom): G4BallSounds {
  const names = openSdat(rom, 'data/sound/pl_sound_data.sdat').names.seq
  return Object.fromEntries(Object.entries(SOUNDS).map(([k, n]) => [k, Math.max(0, names.indexOf('SEQ_SE_DP_' + n))])) as unknown as G4BallSounds
}

/** Images et particules de la Ball `item` (objet inconnu : la Ball ordinaire). */
export function loadGen4Ball(rom: NdsRom, item: number): G4BallData {
  // HeartGold a en plus les images des {#Ball}s de Fargas et de la {#Ball} Compét' (17 à 24)
  const id = IMAGE[item] !== undefined || (isHgss(rom) && item >= 17 && item <= 24) ? item : 4
  // l'archive change de dossier selon la langue
  const path = [...rom.files.keys()].find((p) => p.endsWith('pl_batt_obj.narc'))
  if (!path) throw new Error('archive des Balls introuvable')
  const arc = rom.narc(path)
  const k = IMAGE[id]
  const f = isHgss(rom) ? hgssBallFiles(id) : { palette: 91 + k, chars: 285 + k * 3, burst: id, effect: 0x12 + id, recall: 0x24 }
  const at = f.chars
  const particles = rom.narc('wazaeffect/effectdata/ball_particle.narc')
  return {
    sheet: sheetOf(arc[at], arc[f.palette], arc[at + 2], arc[at + 1]),
    burst: particles[f.burst],
    effect: particles[f.effect],
    recall: particles[f.recall],
    color: ballColors(rom)[id] ?? ballColors(rom)[4], // Fargas : teinte ordinaire (supposé)
    motion: ballMotion(rom),
    sounds: ballSounds(rom)
  }
}
