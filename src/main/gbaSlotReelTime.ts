// Fenêtre « Reel Time » de la machine à sous (bonus Pikachu) lue dans la ROM, après l'écran exécuté à l'émulateur
// (gbaSlotMachineGfx), sans adresse en dur :
// - gabarits : 12 gabarits de sprites collés dans l'ordre du jeu (Pikachu 64x64, antennes / machine / machine cassée 8x16,
//   chiffres, ombre, trou 16x16, éclair 16x32, aura 32x64, explosion 32x32, canard 8x8, fumée 16x16) ; chacun donne taille,
//   palette (étiquette -> liste ROM des palettes), table d'animations (images = n° de cadre) et, sauf pour 4 d'entre eux,
//   sa table d'images en ROM {données, taille} ;
// - Pikachu, antennes, machine et machine cassée : images décompressées en RAM par l'écran (la décompression dont la taille =
//   5 cadres de Pikachu + les 3 morceaux), rangées à la suite dans cet ordre ;
// - sous-sprites : 5 tables {nombre, pointeur} qui se suivent dans les données citées (antennes, machine, cassée, ombre,
//   trou) ; les 2 dernières ont la taille de l'image de leur gabarit ;
// - fenêtre : la fonction qui, exécutée, pose 11 cases une à une (fond 1, taille 2) en avançant de 20 cases dans la grille ;
// - places : CreateSprite(gabarit, x, y, ordre) vus en lisant les fonctions qui citent chaque gabarit ;
// - mouvement : u8[4] puis s16[4] puis s16[4] collés (animations de Pikachu, délais des éclairs, délais de l'éclat de l'aura).
import { inCluster, type CodeCluster } from '@shared/romCluster'
import { romLiterals, thumbCalls } from '@shared/romScan'
import { RT_SPRITES, type RtName, type RtSprite, type SlotReelTimeMeta } from '@shared/slotReelTimeTypes'
import type { Reader } from './gbaMaps'
import { encodePngRgba } from './pngRgba'
import { colors, drawBg, drawSprite, isData, isRom, readTemplate } from './gbaSpriteKit'
import { readAnims, subspriteParts, type Part } from './gbaSlotDisplay'
import type { SetupRun } from './gbaSlotMachineGfx'

const SHAPE: [number, number][] = [[64, 64], [8, 16], [8, 16], [8, 16], [16, 16], [16, 16], [16, 16], [16, 32], [32, 64], [32, 32], [8, 8], [16, 16]]
const TMPL = 0x18
const SUB: RtName[] = ['antennae', 'machine', 'broken', 'shadow', 'gap']
const isRam = (v: number): boolean => v >>> 24 === 2 || v >>> 24 === 3
const tileSum = (ps: Part[]): number => Math.max(...ps.map((p) => p.tile + (p.w / 8) * (p.h / 8))) // tuiles de l'image couvertes (des sous-sprites peuvent partager des tuiles)

function findWindow(r: Reader, cl: CodeCluster, run: SetupRun, mapTarget: number): { src: number; rows: number; row0: number; cols: number } | null {
  for (const f of cl.funcs) {
    if (!thumbCalls(r.rom, f, 200).calls.some((c) => c.target === mapTarget && c.args[0] === 1 && c.args[2] === 2)) continue
    const ew = run.mem.ewram.slice()
    const iw = run.mem.iwram.slice()
    const n = run.recs.length
    try {
      run.cpu.call(f | 1, [0, 0], 100000)
    } catch {
      // fonction qui ne se laisse pas exécuter : suivante
    }
    const got = run.recs.slice(n).filter((k) => k.target === mapTarget && k.a[0] === 1 && k.a[2] === 2 && isData(r, k.a[1]))
    run.mem.ewram.set(ew)
    run.mem.iwram.set(iw)
    const step = got.length > 1 ? got[1].a[1] - got[0].a[1] : 0
    if (got.length >= 8 && step > 0 && step % 2 === 0 && got.every((k, i) => k.a[1] === got[0].a[1] + i * step && k.a[3] === got[0].a[3] + i * 32))
      return { src: got[0].a[1], rows: got.length, row0: got[0].a[3] >> 5, cols: step / 2 }
  }
  return null
}

export function readReelTime(
  r: Reader,
  cl: CodeCluster,
  run: SetupRun,
  mapTarget: number,
  bgTiles: Uint8Array,
  bgPal: number[],
  sprPals: Map<number, number>
): { meta: SlotReelTimeMeta; files: { name: string; data: Buffer }[] } | null {
  const { mem } = run
  const sorted = [...cl.data].sort((a, b) => a - b)
  const t0 = sorted.find((p) => SHAPE.every(([w, h], i) => {
    const t = readTemplate(r, p + i * TMPL)
    return t !== null && t.w === w && t.h === h && t.tileTag === 0xffff
  }))
  if (t0 === undefined) return null
  const tmpl = SHAPE.map((_, i) => t0 + i * TMPL)
  const anims = new Set(tmpl.map((t) => r.u32(r.off(t) + 8)))
  // sous-sprites : 5 tables qui se suivent ; ombre et trou = taille de leur image
  const imgTab = (i: number): number => r.u32(r.off(tmpl[i]) + 12)
  const sizeOf = (i: number): number => (isData(r, imgTab(i)) ? r.u16(r.off(imgTab(i)) + 4) / 32 : -1)
  const valid = sorted.filter((p) => subspriteParts(r, p, 0) !== null)
  let subs: Part[][] | null = null
  for (let i = 0; i + 4 < valid.length && !subs; i++) {
    const ps = valid.slice(i, i + 5).map((p) => subspriteParts(r, p, 0)!)
    if (tileSum(ps[3]) === sizeOf(5) && tileSum(ps[4]) === sizeOf(6)) subs = ps
  }
  if (!subs) return null
  // images décompressées : Pikachu (cadres), antennes, machine, cassée
  const anim = (i: number): ReturnType<typeof readAnims> => readAnims(r, r.u32(r.off(tmpl[i]) + 8), anims)
  const nImg = (i: number): number => Math.max(...anim(i).flatMap((a) => a.flatMap((c) => ('img' in c ? [c.img] : []))), 0) + 1
  const frame0 = (SHAPE[0][0] * SHAPE[0][1]) / 2
  const sizes = [frame0, ...subs.slice(0, 3).map((p) => tileSum(p) * 32)]
  const total = frame0 * nImg(0) + sizes.slice(1).reduce((a, b) => a + b, 0)
  const lz = run.recs.find((k) => isRom(r, k.a[0]) && r.u8(r.off(k.a[0])) === 0x10 && r.u32(r.off(k.a[0])) >>> 8 === total && isRam(k.a[1]))
  if (!lz) return null
  const ram = (o: number, n: number): Uint8Array => Uint8Array.from({ length: n }, (_, i) => mem.r8(lz.a[1] + o + i))
  const rom = (p: number, n: number): Uint8Array => Uint8Array.from(r.rom.subarray(r.off(p), r.off(p) + n))
  // positions : appels CreateSprite(gabarit, x, y, ordre) dans les fonctions qui citent les gabarits
  // CreateSprite = cible la plus appelée avec un gabarit en 1er argument
  const hits = new Map<number, number>()
  const fnCalls = cl.funcs.map((f, i) => {
    const n = Math.min(200, ((cl.funcs[i + 1] ?? f + 400) - f) >> 1) // jusqu au début de la fonction suivante
    return { lits: romLiterals(r.rom, f, n).filter((v) => tmpl.includes(v)), calls: thumbCalls(r.rom, f, n).calls }
  })
  for (const { calls } of fnCalls) for (const c of calls) if (tmpl.includes(c.args[0] ?? -1)) hits.set(c.target, (hits.get(c.target) ?? 0) + 1)
  const create = [...hits.entries()].sort((x, y) => y[1] - x[1])[0]?.[0]
  const at = new Map<number, RtSprite['at']>()
  const pos = (c: { args: (number | null)[] }): RtSprite['at'][number] => ({ x: c.args[1] === null ? null : (c.args[1] << 16) >> 16, y: c.args[2] === null ? null : (c.args[2] << 16) >> 16, z: c.args[3] ?? 0 })
  for (const { lits, calls } of fnCalls) {
    const mk = calls.filter((c) => c.target === create)
    lits.forEach((t, k) => {
      const own = mk.filter((c) => c.args[0] === t)
      if (!at.has(t)) at.set(t, (lits.length === 1 ? mk : own.length ? own : mk[k] ? [mk[k]] : []).map(pos))
    })
  }
  const files: { name: string; data: Buffer }[] = []
  const sprites = {} as Record<RtName, RtSprite>
  const flash = (p: number[]): number[] => p.map((c, i) => (i === 3 ? 0x7fff : c)) // couleur 3 passée au blanc (16/16)
  RT_SPRITES.forEach((name, i) => {
    const t = readTemplate(r, tmpl[i])!
    const palAt = sprPals.get(t.palTag)
    if (palAt === undefined) throw new Error('palette')
    const pal = colors(r, palAt)
    const frames = nImg(i)
    const subI = SUB.indexOf(name as (typeof SUB)[number])
    const parts = subI >= 0 ? subs![subI] : [{ x: -t.w / 2, y: -t.h / 2, w: t.w, h: t.h, tile: 0 }]
    const x0 = Math.min(...parts.map((p) => p.x))
    const y0 = Math.min(...parts.map((p) => p.y))
    const w = Math.max(...parts.map((p) => p.x + p.w)) - x0
    const h = Math.max(...parts.map((p) => p.y + p.h)) - y0
    const strip = (palette: number[]): Buffer => {
      const px = Buffer.alloc(w * frames * h * 4)
      for (let f = 0; f < frames; f++) {
        let sheet: Uint8Array
        if (i === 0) sheet = ram(f * frame0, frame0)
        else if (subI >= 0 && subI < 3) {
          sheet = ram(frame0 * nImg(0) + sizes.slice(1, subI + 1).reduce((a, b) => a + b, 0), sizes[subI + 1])
        } else {
          const e = r.off(imgTab(i)) + f * 8
          sheet = rom(r.u32(e), r.u16(e + 4))
        }
        for (const p of parts) drawSprite(px, w * frames, f * w + p.x - x0, sheet, p.tile, p.w, p.h, palette, p.y - y0)
      }
      return encodePngRgba(w * frames, h, px)
    }
    files.push({ name: `slot-rt-${name}.png`, data: strip(pal) })
    if (name === 'aura') files.push({ name: 'slot-rt-aura-flash.png', data: strip(flash(pal)) })
    sprites[name] = { file: `slot-rt-${name}.png`, frames, w, h, ox: x0, oy: y0, pal, anims: anim(i), at: at.get(tmpl[i]) ?? [] }
  })
  // fenêtre
  const win = findWindow(r, cl, run, mapTarget)
  if (!win) return null
  const map = new Uint8Array(0x800)
  const compact = rom(win.src, win.cols * win.rows * 2)
  for (let c = 0; c < win.cols; c++)
    for (let row = 0; row < win.rows; row++) {
      const o = (row * 32 + c) * 2
      const s = r.off(win.src) + (row * win.cols + c) * 2
      map[o] = r.u8(s)
      map[o + 1] = r.u8(s + 1)
    }
  const full = drawBg(bgTiles, map, bgPal, true)
  const [ww, wh] = [win.cols * 8, win.rows * 8]
  const crop = Buffer.alloc(ww * wh * 4)
  for (let y = 0; y < wh; y++) full.copy(crop, y * ww * 4, y * 240 * 4, (y * 240 + ww) * 4)
  files.push({ name: 'slot-rt-window.png', data: encodePngRgba(ww, wh, crop) })
  // mouvement : u8[4] 1..5 croissants, puis s16[4] décroissants (délais des éclairs), puis s16[4] (éclat de l'aura)
  let motion: SlotReelTimeMeta['motion'] | null = null
  for (const p of sorted) {
    const o = r.off(p)
    const ids = [0, 1, 2, 3].map((k) => r.u8(o + k))
    const hs = (a: number): number[] => [0, 1, 2, 3].map((k) => r.u16(o + a + k * 2))
    const down = (v: number[]): boolean => v.every((x, k) => x > 0 && x <= 256 && (k === 0 || x < v[k - 1]))
    if (ids.every((v, k) => v >= 1 && v <= 5 && (k === 0 || v >= ids[k - 1])) && ids[3] > ids[0] && down(hs(4)) && down(hs(12)) && hs(12)[0] < hs(4)[3] * 2)
      motion = { pikachuAnim: ids, boltDelay: hs(4), auraFlashDelay: hs(12) }
    if (motion) break
  }
  if (!motion) return null
  return { meta: { sprites, auraFlash: { file: 'slot-rt-aura-flash.png', index: 3 }, window: { file: 'slot-rt-window.png', cols: win.cols, rows: win.rows, row0: win.row0, map: Buffer.from(compact).toString('base64') }, motion }, files }
}
