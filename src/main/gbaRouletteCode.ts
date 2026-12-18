// Roulette de la salle de jeux (Émeraude), lue dans la ROM du joueur sans adresse en dur :
// - entrée : special PlayRoulette (table gSpecials, comme les machines à sous) ; sa grappe de code (romCluster) donne le
//   fichier du jeu, ses tables de pointeurs (choix oui / non) et ses pointeurs de données ;
// - fonction de chargement de l'écran : celle de la grappe qui charge la palette des fonds (appel avec r1 = 0 et r2 = 14
//   palettes de 32 octets) ; elle fait un pas par appel (9 pas) : exécutée à l'émulateur Thumb, chaque appel hors de la
//   grappe est noté (cible, r0-r3) et remplacé : réserve de mémoire, décompression LZ, copie de carte...
// - textes : 13 phrases d'un même bloc de la ROM, la 1re (mise minimum) = la plus basse phrase citée par le code (pointeurs pairs ou impairs).
import { codeCluster, inCluster, type CodeCluster } from '@shared/romCluster'
import { romLiterals, thumbCalls } from '@shared/romScan'
import { Cpu, Memory, lz77 } from '@shared/thumb'
import { EM_PLAY_ROULETTE } from '@shared/mauville'
import type { RouletteTexts } from '@shared/rouletteTypes'
import type { Reader } from './gbaMaps'
import { engineOf } from './gbaMaps'
import { textAt } from './gbaOakIntro'
import { BASE, isRom } from './gbaSpriteKit'
import { specialFunc } from './romSpecials'

export interface RouletteCode {
  entry: number
  cluster: CodeCluster
  load: number // fonction de chargement de l'écran
}

export function readRouletteCode(r: Reader): RouletteCode | null {
  if (engineOf(r) !== 'emerald') return null
  const f = specialFunc(r, EM_PLAY_ROULETTE)
  if (f === null) return null
  const entry = f + BASE
  const cluster = codeCluster(r.rom, entry)
  const load = cluster.funcs.find((fn) => thumbCalls(r.rom, fn, 900).calls.some((c) => c.args[1] === 0 && c.args[2] === 0x1c0))
  return load === undefined ? null : { entry, cluster, load }
}

export interface Rec {
  target: number
  a: number[]
  sheet?: { tag: number; data: Uint8Array } // LoadSpriteSheet(&{données RAM, taille, étiquette}) : octets copiés à l appel
}

export interface RouletteRun {
  mem: Memory
  recs: Rec[]
  grid: { ptr: number; size: number } | null // carte de la grille décompressée par le code (tas)
}

const isRam = (v: number): boolean => v >>> 24 === 2 || v >>> 24 === 3

export function lzBytes(r: Reader, ptr: number): Uint8Array {
  const m = new Memory(new Uint8Array(r.rom))
  lz77(m, ptr, 0x02000000)
  const n = m.r32(ptr) >>> 8
  return Uint8Array.from({ length: n }, (_, i) => m.r8(0x02000000 + i))
}

// Exécute les 9 pas de la fonction de chargement.
export function runRouletteSetup(r: Reader, code: RouletteCode): RouletteRun | null {
  const mem = new Memory(new Uint8Array(r.rom))
  const cpu = new Cpu(mem)
  const recs: Rec[] = []
  let grid: RouletteRun['grid'] = null
  let top = 0x02000000
  const alloc = (n: number): number => {
    const p = top
    top += (n + 7) & ~7
    return p
  }
  cpu.hook = (addr, c) => {
    if (inCluster(code.cluster, addr)) return false
    const a = [c.r[0], c.r[1], c.r[2], c.r[3]]
    const rec: Rec = { target: addr, a }
    recs.push(rec)
    if (isRam(a[0]) && isRam(mem.r32(a[0]))) {
      const [data, size, tag] = [mem.r32(a[0]), mem.r16(a[0] + 4), mem.r16(a[0] + 6)]
      if (size > 0 && size <= 0x8000 && tag <= 0x20) rec.sheet = { tag, data: Uint8Array.from({ length: size }, (_, i) => mem.r8(data + i)) }
    }
    c.r[0] = 0
    if (isRom(r, a[0]) && r.u8(r.off(a[0])) === 0x10) {
      const dst = a[1] >>> 24
      if (dst === 2) lz77(mem, a[0], a[1]) // LZ77UnCompWram(src, tampon)
      else if (dst === 3) {
        // malloc_and_decompress(src, &taille) : tas, taille écrite
        const n = mem.r32(a[0]) >>> 8
        const p = alloc(n)
        lz77(mem, a[0], p)
        mem.w32(a[1], n)
        grid ??= { ptr: p, size: n }
        c.r[0] = p
      }
    } else if (a[0] > 0 && a[0] <= 0x8000) c.r[0] = alloc(a[0]) // AllocZeroed(taille) : tas vidé
    return true
  }
  for (let i = 0; i < 10; i++) cpu.call(code.load | 1, [], 400000)
  return { mem, recs, grid }
}

const TEXT_NAMES = ['minBet', 'notEnough', 'special', 'controls', 'hit', 'jackpot', 'nothing', 'won', 'noCoins', 'keepPlaying', 'cleared', 'noCase', 'caseFull'] as const

// Le bloc des 13 phrases : la plus basse phrase citée par le code est la 1re (mise minimum), les autres suivent dans la ROM.
export function readRouletteTexts(r: Reader, code: RouletteCode): RouletteTexts | null {
  // pointeurs de phrases du code (adresses paires ou impaires : un texte peut commencer n'importe où)
  const lits = new Set<number>()
  for (const fn of code.cluster.funcs) for (const v of romLiterals(r.rom, fn, 300)) if (isRom(r, v) && isPhrase(textAt(r, v))) lits.add(v)
  const cited = [...lits].sort((a, b) => a - b)
  if (!cited.length) return null
  const block = (from: number): number[] => {
    const starts: number[] = []
    for (let p = from; starts.length < TEXT_NAMES.length; ) {
      starts.push(p)
      let e = r.off(p)
      while (r.u8(e) !== 0xff && e < r.rom.length - 1) e++
      p = BASE + e + 1
    }
    return starts
  }
  // le bon bloc est celui qui contient le plus de phrases citées par le code (les pointeurs en trop viennent d'autres fichiers)
  const best = cited.map((p) => ({ p, starts: block(p) })).map((b) => ({ ...b, n: cited.filter((c) => c >= b.starts[0] && c <= b.starts[12]).length })).sort((a, b) => b.n - a.n || a.p - b.p)[0]
  const starts = best.starts
  const out: Record<string, string> = {}
  for (let i = 0; i < TEXT_NAMES.length; i++) {
    const t = textAt(r, starts[i])
    if (!t) return null
    out[TEXT_NAMES[i]] = t
  }
  // contrôle de forme : seules la mise minimum et les gains contiennent un nombre ({STR1})
  const withNum = TEXT_NAMES.filter((n) => out[n].includes('{STR1}'))
  if (withNum.join() !== 'minBet,won') return null
  return out as unknown as RouletteTexts
}

// Vraie phrase (et non des octets de données lus comme du texte) : surtout des minuscules, des espaces, de la ponctuation.
function isPhrase(t: string | null): boolean {
  if (!t || t.length < 8 || t.length > 200) return false
  return (t.match(/[a-z]/g)?.length ?? 0) >= t.length * 0.4 && !/[₽ᵉʳ\x00-\x08]/.test(t)
}
