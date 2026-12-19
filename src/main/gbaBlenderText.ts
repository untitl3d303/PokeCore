// Mixeur à baies : textes et numéros de sons, lus dans la ROM par structure.
// - textes : deux blocs de phrases consécutives du fichier du jeu. Bloc A (9 phrases) : la phrase citée par le code qui est
//   suivie de la phrase « \p » seule ; bloc B (23 phrases) : la phrase « . » est suivie de « \n » puis « espace » (motif
//   d'octets), on remonte de 16 phrases jusqu'à la 1re ;
// - sons : PlaySE = la fonction du fichier appelée avec le plus de numéros de chanson (20 à 130) ; la fonction de mise en marche
//   joue 3 sons et lance la musique (appel à un numéro de 300 à 500), la fonction des notes joue 3 sons sans musique.
import { thumbCalls, type ThumbCall } from '@shared/romScan'
import type { BlenderSounds, BlenderTexts } from '@shared/blenderTypes'
import type { Reader } from './gbaMaps'
import { blockWord } from './gbaSafariEm'
import { chr } from './gbaText'
import { BASE, isRom } from './gbaSpriteKit'
import type { BlenderCode } from './gbaBlender'

function textOff(r: Reader, o: number): string {
  let s = ''
  for (let i = 0; i < 200; i++) {
    const b = r.u8(o + i)
    if (b === 0xff) break
    if (b === 0x55) {
      s += blockWord(r)
      i += 4
    } else if (b === 0xfe || b === 0xfa) s += '\n'
    else if (b === 0xfb) s += '\n\n'
    else if (b === 0xfd && r.u8(o + i + 1) >= 2 && r.u8(o + i + 1) <= 4) {
      s += '{STR' + (r.u8(o + i + 1) - 1) + '}' // tampon de texte (français : « BAIE {nom} », le mot passe avant le nom)
      i++
    } else s += chr(b) ?? ''
  }
  return s
}
const lenAt = (r: Reader, o: number): number => {
  let n = 0
  while (r.u8(o + n) !== 0xff && n < 200) n++
  return n
}

export function readBlenderTexts(r: Reader, code: BlenderCode): BlenderTexts | null {
  const cited = new Set<number>()
  // tous les mots de la réserve de constantes comptent aussi : on relit les littéraux
  const lits = code.funcs.flatMap((fn) => literalPtrs(r, fn))
  for (const v of lits) cited.add(r.off(v))
  // bloc A : une phrase citée suivie de la phrase « \p » seule
  let a: number[] | null = null
  for (const o of [...cited].sort((x, y) => x - y)) {
    const next = o + lenAt(r, o) + 1
    if (r.u8(next) === 0xfb && r.u8(next + 1) === 0xff && lenAt(r, o) > 20) {
      const starts: number[] = []
      for (let p = o; starts.length < 9; p += lenAt(r, p) + 1) starts.push(p)
      a = starts
      break
    }
  }
  if (!a) return null
  // bloc B : « . » « \n » « espace »
  const pat = [0xff, 0xad, 0xff, 0xfe, 0xff, 0x00, 0xff]
  let dot = -1
  for (let o = a[8]; o < a[8] + 0x3000 && dot < 0; o++) if (pat.every((b, i) => r.u8(o + i) === b)) dot = o + 1
  if (dot < 0) return null
  const starts: number[] = [dot]
  for (let k = 0; k < 16; k++) {
    let e = starts[0] - 2 // dernier octet de la phrase précédente
    while (e > 0 && r.u8(e) !== 0xff) e--
    starts.unshift(e + 1)
  }
  const b = starts.map((o) => textOff(r, o)) // 17 phrases : indices 0 (1re) à 16 (« . »)
  const rest: number[] = []
  for (let p = dot; rest.length < 7; p += lenAt(r, p) + 1) rest.push(p)
  const t = (i: number): string => textOff(r, a![i])
  const tb = (i: number): string => (i < 16 ? b[i] : textOff(r, rest[i - 16]))
  // indices du bloc B : 3 « une autre baie ? », 4 plus de baies, 5 Coffret plein, 8 résultats, 10 « baie », 11 temps, 12 min, 13 s, 14 vitesse, 15 tours, 19 classement, 20 niveau, 21 douceur
  return {
    start: t(0),
    wasMade: t(2),
    names: [3, 4, 5, 6, 7, 8].map(t),
    again: tb(3),
    noBerries: tb(4),
    caseFull: tb(5),
    results: tb(8),
    spaceBerry: tb(10),
    time: tb(11),
    min: tb(12),
    sec: tb(13),
    maxSpeed: tb(14),
    rpm: tb(15),
    ranking: tb(19),
    levelIs: tb(20),
    feelIs: tb(21)
  }
}

// Pointeurs de données cités par « ldr rX, =valeur » (réserve de constantes) dans une fonction
function literalPtrs(r: Reader, fn: number): number[] {
  const out: number[] = []
  let o = fn & 0x1ffffff & ~1
  for (let n = 0; n < 900; n++, o += 2) {
    const h = r.u16(o)
    if (n > 0 && (h & 0xff00) === 0xb500) break
    if ((h & 0xf800) === 0x4800) {
      const v = r.u32(((o + 4) & ~3) + (h & 255) * 4)
      if (isRom(r, v) && (v & 1) === 0) out.push(v)
    }
  }
  return out
}

export function readBlenderSounds(r: Reader, code: BlenderCode): BlenderSounds {
  const none: BlenderSounds = { fall: null, door: null, motor: null, music: null, best: null, good: null, miss: null, tray: null, bounce: null, pin: null, select: null }
  const per = code.funcs.map((fn) => ({ fn, calls: allCalls(r, fn) }))
  // PlaySE : la fonction appelée avec le plus de numéros de chanson de 20 à 130 (un seul argument)
  const score = new Map<number, number>()
  for (const { calls } of per) for (const k of calls) if (k.args[0] !== null && k.args[0] >= 20 && k.args[0] <= 130 && k.args[1] === null) score.set(k.target, (score.get(k.target) ?? 0) + 1)
  const best = [...score].sort((x, y) => y[1] - x[1])[0]
  if (!best || best[1] < 6) return none
  const playSe = best[0]
  const out = { ...none }
  const singles: number[] = []
  const threes: { se: number[]; music: number | null }[] = []
  for (const { calls } of per) {
    const se = calls.filter((k) => k.target === playSe && k.args[0] !== null).map((k) => k.args[0] as number)
    const bgm = calls.find((k) => k.target !== playSe && k.args[0] !== null && k.args[0] >= 300 && k.args[0] <= 500 && k.args[1] === null)
    if (se.length === 3) threes.push({ se, music: bgm ? (bgm.args[0] as number) : null })
    else if (se.length === 1) singles.push(se[0])
  }
  // mise en marche (tombe, se pose, moteur) = la fonction à 3 sons qui lance une musique ; notes (parfait, bien, raté) = l'autre
  const start = threes.find((t) => t.music !== null) ?? threes[0]
  const notes = threes.find((t) => t !== start)
  if (start) Object.assign(out, { fall: start.se[0], door: start.se[1], motor: start.se[2], music: start.music })
  if (notes) Object.assign(out, { best: notes.se[0], good: notes.se[1], miss: notes.se[2] })
  // fonctions à un seul son, dans l'ordre du fichier : rebond de la baie, sauvegarde, compte à rebours, « Go ! », choix
  if (singles.length >= 5) Object.assign(out, { tray: singles[singles.length - 5], bounce: singles[singles.length - 3], pin: singles[singles.length - 2], select: singles[singles.length - 1] })
  return out
}

// Appels d'une fonction jusqu'à la suivante : thumbCalls s'arrête au 1er retour (bx), on reprend après chacun
export function allCalls(r: Reader, fn: number): ThumbCall[] {
  const out: ThumbCall[] = []
  let o = fn & 0x1ffffff & ~1
  const start = o
  let end = o + 2
  while (end - start < 0x1800 && (r.u16(end) & 0xff00) !== 0xb500) end += 2
  while (o < end) {
    out.push(...thumbCalls(r.rom, BASE + o, (end - o) >> 1).calls)
    let p = o
    while (p < end && (r.u16(p) & 0xff00) !== 0x4700) p += 2
    o = p + 2
  }
  return out
}
