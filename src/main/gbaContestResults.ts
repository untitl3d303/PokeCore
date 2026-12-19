// Concours (Émeraude) : écran des résultats lu dans la ROM par structure.
// Ancre : le modèle des 4 fenêtres de noms (fond 1, x 7, y 4/7/10/13, 12 x 2, palette 15, blocs 770/794/818/842) ; le code de l'écran suit :
// - fonction de chargement des fonds : décompression LZ des tuiles vers le début de la mémoire vidéo, 3 grilles (fond 3 = défilant, 2 = interface,
//   0 = bandeau du gagnant), palette de 512 octets, palette de la fenêtre de texte (16 couleurs, indice 240) suivie de ses 8 tuiles ;
// - fonction des titres (appelée par la précédente) : 11 grilles brutes dans l'ordre Lien, 4 rangs, 5 catégories, mot « concours » ;
//   les positions viennent des appels, les tailles des arguments de pile ;
// - phrases : appels du code des tâches dont le 1er argument est un texte (annonce, 1re manche, 2e manche) et phrase du gagnant (2 variables) ;
// - confettis : structures {données LZ, taille 0x220, étiquette} puis {palette LZ, étiquette}.
import { blTargets, romLiterals, thumbCalls, type ThumbCall } from '@shared/romScan'
import { Cpu, Memory } from '@shared/thumb'
import type { Rect, ResultsGfx } from '@shared/contestHallGfx'
import { engineOf, type Reader } from './gbaMaps'
import { decode } from './gbaText'
import { lzBytes } from './gbaRouletteCode'
import { BASE, isRom } from './gbaSpriteKit'

const b64 = (u: Uint8Array): string => Buffer.from(u).toString('base64')
const VRAM = 0x06000000
const isLz = (r: Reader, v: number | null): v is number => isRom(r, v) && r.u8(r.off(v)) === 0x10 && (r.u32(r.off(v)) >>> 8) >= 0x20
const pal16 = (bytes: Uint8Array): number[] => Array.from({ length: bytes.length >> 1 }, (_, i) => (bytes[i * 2] | (bytes[i * 2 + 1] << 8)) & 0x7fff)

function windowTemplateRefs(r: Reader): number[] {
  const out: number[] = []
  for (let t = 0; t + 32 <= r.rom.length; t += 4) {
    const ok = [4, 7, 10, 13].every((top, i) => r.u8(t + i * 8) === 1 && r.u8(t + i * 8 + 1) === 7 && r.u8(t + i * 8 + 2) === top && r.u8(t + i * 8 + 3) === 12 && r.u8(t + i * 8 + 4) === 2 && r.u8(t + i * 8 + 5) === 15 && r.u16(t + i * 8 + 6) === 770 + i * 24)
    if (!ok) continue
    const word = (BASE + t) >>> 0
    for (let o = 0; o + 4 <= r.rom.length; o += 4) if (r.u32(o) === word) out.push(o)
  }
  return out
}

// Titres : la fonction du jeu est exécutée à l'émulateur pour chaque rang et chaque catégorie ; chaque copie de grille (fond 2, source en ROM)
// est notée avec sa position et sa taille (arguments r2, r3 et pile). Variables lues par la fonction, dans l'ordre : drapeaux du lien, rang, catégorie.
function runTitle(r: Reader, fn: number, vars: number[], rank: number, cat: number): Rect[] {
  const mem = new Memory(r.rom)
  mem.w8(vars[0], 0)
  mem.w16(vars[1], rank)
  mem.w16(vars[2], cat)
  const cpu = new Cpu(mem)
  const out: Rect[] = []
  cpu.hook = (addr, c) => {
    if (addr >= 0x0ffffff0 || addr === (fn & ~1)) return false
    if (c.r[0] === 2 && isRom(r, c.r[1]) && c.r[1] >= BASE + 0x100000) {
      const w = mem.r32(c.r[13])
      const h = mem.r32(c.r[13] + 4)
      if (w > 0 && w <= 32 && h > 0 && h <= 4) {
        const o = r.off(c.r[1])
        out.push({ x: c.r[2], y: c.r[3], w, h, cells: Array.from({ length: w * h }, (_, i) => r.u16(o + i * 2)) })
      }
    }
    return true
  }
  cpu.call(fn, [], 20000)
  return out
}

function titleRects(r: Reader, fn: number): ResultsGfx['title'] | null {
  const vars = romLiterals(r.rom, fn, 400).filter((v) => v >>> 24 === 2)
  if (vars.length < 3) return null
  const ranks = [0, 1, 2, 3].map((k) => runTitle(r, fn, vars, k, 0))
  const cats = [0, 1, 2, 3, 4].map((c) => runTitle(r, fn, vars, 0, c))
  if (ranks.some((l) => l.length < 3) || cats.some((l) => l.length < 3)) return null
  return { ranks: ranks.map((l) => l[0]), cats: cats.map((l) => l[1]), word: ranks[0][2] }
}

const textAt = (r: Reader, v: number | null): string => (v !== null && r.isPtr(v) ? decode(r, r.off(v), true) ?? '' : '')
const isSentence = (t: string): boolean => t.length > 4 && /[a-zA-Zé]{3}/.test(t) && !/[\u0080-\u00bf]/.test(t)

export function extractResultsGfx(r: Reader): ResultsGfx | null {
  if (engineOf(r) !== 'emerald') return null
  for (const ref of windowTemplateRefs(r)) {
    const funcs: number[] = []
    for (let a = ref - 0x200; a < ref + 0x6000; a += 2) if ((r.u16(a) & 0xff00) === 0xb500) funcs.push(BASE + a)
    const bgFn = funcs.find((f) => thumbCalls(r.rom, f, 300).calls.some((c) => c.args[1] === VRAM && isLz(r, c.args[0])))
    if (bgFn === undefined) continue
    const bgCalls = thumbCalls(r.rom, bgFn, 300).calls
    const tiles = bgCalls.find((c) => c.args[1] === VRAM && isLz(r, c.args[0]))?.args[0]
    const map = (bg: number): number | undefined => bgCalls.find((c) => c.args[0] === bg && isLz(r, c.args[1]) && c.args[2] === 0 && c.args[3] === 0)?.args[1] ?? undefined
    const pal = bgCalls.find((c) => c.args[1] === 0 && c.args[2] === 0x200 && isLz(r, c.args[0]))?.args[0]
    const winPal = bgCalls.find((c) => c.args[1] === 0xf0 && c.args[2] === 0x20 && isRom(r, c.args[0]))?.args[0]
    const [m3, m2, m0] = [map(3), map(2), map(0)]
    if (tiles == null || m3 == null || m2 == null || m0 == null || pal == null || winPal == null) continue
    let title: ResultsGfx['title'] | null = null
    for (const t of blTargets(r.rom, bgFn, 300)) {
      const c = thumbCalls(r.rom, t, 400).calls
      if (c.filter((k) => k.args[0] === 2 && isRom(r, k.args[1])).length >= 5) {
        title = titleRects(r, t)
        if (title) break
      }
    }
    if (!title) continue
    // sons : la musique est l'appel (un seul argument 0x100-0x1ff) de la fonction de démarrage ; les effets sont les appels de la fonction voisine (lecture d'un effet)
    const start = funcs.find((f) => thumbCalls(r.rom, f, 900).calls.some((c) => c.target === bgFn))
    const bgm = start === undefined ? undefined : thumbCalls(r.rom, start, 900).calls.find((c) => c.args[0] !== null && c.args[0] >= 0x100 && c.args[0] < 0x200 && c.args[1] === null)
    // phrases et confettis : appels de tout le code des tâches
    const calls: ThumbCall[] = []
    for (const f of funcs) calls.push(...thumbCalls(r.rom, f, 500).calls)
    const byTarget = new Map<number, ThumbCall[]>()
    for (const c of calls) if (isSentence(textAt(r, c.args[0]))) byTarget.set(c.target, [...(byTarget.get(c.target) ?? []), c])
    const se: number[] = []
    for (const c of [...calls].sort((a, b) => a.at - b.at)) if (bgm && c.target !== bgm.target && Math.abs(c.target - bgm.target) <= 0x80 && c.args[0] !== null && c.args[0] < 0x200 && !se.includes(c.args[0])) se.push(c.args[0])
    if (!bgm || se.length < 3) continue
    const draw = [...byTarget.values()].find((l) => l.length >= 3)
    const winner = calls.map((c) => textAt(r, c.args[1])).find((t) => t.includes('{STR1}') && t.includes('{STR2}') && t.length < 60)
    if (!draw || !winner) continue
    const [announce, preliminary, round2] = draw.sort((a, b) => a.at - b.at).slice(0, 3).map((c) => textAt(r, c.args[0]))
    const sheet = calls.find((c) => isRom(r, c.args[0]) && isLz(r, r.u32(r.off(c.args[0]))) && r.u16(r.off(c.args[0]) + 4) === 0x220)
    const sheetIdx = sheet ? calls.indexOf(sheet) : -1
    const palCall = sheetIdx >= 0 ? calls.slice(sheetIdx + 1, sheetIdx + 4).find((c) => isRom(r, c.args[0]) && isLz(r, r.u32(r.off(c.args[0])))) : undefined
    if (!sheet || !palCall) continue
    const confetti = r.u32(r.off(sheet.args[0]!))
    const confettiPal = r.u32(r.off(palCall.args[0]!))
    return {
      tiles: b64(lzBytes(r, tiles)),
      maps: { bg: b64(lzBytes(r, m3)), ui: b64(lzBytes(r, m2)), banner: b64(lzBytes(r, m0)) },
      pal: pal16(lzBytes(r, pal)),
      windowPal: pal16(r.rom.subarray(r.off(winPal), r.off(winPal) + 32)),
      windowTiles: b64(r.rom.subarray(r.off(winPal) + 32, r.off(winPal) + 32 + 256)),
      confettiTiles: b64(lzBytes(r, confetti)),
      confettiPal: pal16(lzBytes(r, confettiPal)),
      title,
      texts: { announce, preliminary, round2, winner },
      sounds: { music: bgm.args[0]!, place: se[0], boo: se[1], pin: se[2] }
    }
  }
  return null
}
