// Sac du Prof. Seko (Émeraude, special ChooseStarter) : écran de choix du premier monstre, lu dans la ROM du joueur.
// Tout part de la fonction du special (gSpecials, numéro vérifié FR/USA) : SetMainCallback2(écran) + savedCallback (don) :
// - écran (CB2_ChooseStarter) : décor LZ vers 0x6000000 et ses deux grilles (sac, herbe) vers la VRAM, palette du décor
//   (LoadPalette(x, 0, 0x40)), feuilles de sprites compressées (balles + main, cercle), palettes de sprites, main
//   (CreateSprite(gabarit, 120, 56)), balles (gabarit + table de 3 positions), tâche qui affiche « Seko en danger » ;
// - don (CB2_GiveStarter) : variable du starter (GetVarPointer), table des 3 espèces (fonction appelée juste après), niveau (ScriptGiveMon).
// Vérifié (ROM FR) : special 0x80B114C, écran 0x8133B50, don 0x80B116C, espèces 0x85B63E4, décor 0x85B53F0.
import { decompressLz77 } from '@shared/lz77'
import { functionStart, romLiterals, thumbCalls } from '@shared/romScan'
import { nationalOf } from '@shared/dexOrder'
import { EM_CHOOSE_STARTER } from '@shared/specialCoverage'
import type { StarterChooseMeta, StarterSprite } from '@shared/starterChoose'
import type { Reader } from './gbaMaps'
import { decode } from './gbaText'
import { specialFunc } from './romSpecialScan'
import { findDexOrder } from './gbaDexOrder'
import { encodePngRgba } from './pngRgba'
import { BASE, SCREEN_H, SCREEN_W, colors, drawBg, drawSprite, isData, isRom, isThumb, readTemplate, setColor } from './gbaSpriteKit'

export interface StarterChooseData {
  meta: StarterChooseMeta
  files: { name: string; data: Buffer }[]
}

const VRAM = 0x06000000

// Images d'une animation de sprite (ANIMCMD_FRAME = image 16 bits + durée 6 bits ; fin/saut/boucle : 1er demi-mot >= 0xFFFC).
function animFrames(r: Reader, animsPtr: number, count: number): { tile: number; d: number }[][] {
  const out: { tile: number; d: number }[][] = []
  for (let a = 0; a < count; a++) {
    const p = r.u32(r.off(animsPtr) + a * 4)
    if (!isData(r, p)) break
    const frames: { tile: number; d: number }[] = []
    for (let o = r.off(p); frames.length < 32; o += 4) {
      const t = r.u16(o)
      if (t >= 0xfffc) break
      frames.push({ tile: t, d: r.u16(o + 2) & 0x3f })
    }
    out.push(frames)
  }
  return out
}

// Texte du jeu à cette adresse (les textes FR sont souvent à une adresse impaire), ou null si ce n'en est pas un.
function textOf(r: Reader, v: number): string | null {
  if (!isRom(r, v)) return null
  const t = decode(r, v - BASE)
  return t && t.length >= 12 && /[a-zA-Zé]{3}/.test(t) ? t : null
}

// Fonctions de tâches qui se suivent (pointeurs de code dans les constantes), et leurs textes, dans l'ordre de passage.
function taskTexts(r: Reader, first: number, near: number): string[] {
  const seen = new Set<number>()
  const texts: string[] = []
  const queue = [first]
  while (queue.length && seen.size < 16) {
    const fn = queue.shift()!
    if (seen.has(fn)) continue
    seen.add(fn)
    for (const v of romLiterals(r.rom, fn, 200)) {
      const t = textOf(r, v)
      if (t && !texts.includes(t)) texts.push(t)
      else if (isThumb(r, v) && Math.abs(v - near) < 0x1000) queue.push(v)
    }
  }
  return texts
}

/// Adversaire du 1er combat (BATTLE_TYPE_FIRST_BATTLE) : le seul appel CreateMon(gEnemyParty, espèce, niveau 2, IV au hasard)
// du jeu (vérifié FR : 0x8032718 dans 0x803269C, espèce interne 288).
// CreateMon = l'appel de ScriptGiveMon avec USE_RANDOM_IVS (0x20) en 4e argument.
function firstBattleFoe(r: Reader, giveMon: number): { species: number; level: number } | null {
  const createMon = thumbCalls(r.rom, giveMon, 200).calls.find((c) => c.args[3] === 0x20)?.target
  if (createMon === undefined) return null
  const found: { species: number; level: number }[] = []
  const seen = new Set<number>()
  for (let o = 0; o + 4 < r.rom.length; o += 2) {
    const h = r.u16(o)
    const l = r.u16(o + 2)
    if ((h & 0xf800) !== 0xf000 || (l & 0xf800) !== 0xf800) continue
    const t = (BASE + o + 4 + (((h & 0x7ff) << 21) >> 9) + ((l & 0x7ff) << 1)) >>> 0
    if (t !== createMon) continue
    const fn = functionStart(r.rom, BASE + o)
    if (fn === null || seen.has(fn)) continue
    seen.add(fn)
    for (const c of thumbCalls(r.rom, fn, 400).calls)
      if (c.target === createMon && c.args[2] === 2 && c.args[1] !== null && c.args[1] > 0 && c.args[1] < 450 && c.args[3] === 0x20) found.push({ species: c.args[1], level: 2 })
  }
  return found.length === 1 ? found[0] : null
}

export function extractStarterChoose(r: Reader): StarterChooseData | null {
  const f = specialFunc(r, EM_CHOOSE_STARTER)
  if (f === null) return null
  const code = romLiterals(r.rom, f + BASE, 20).filter((v) => isThumb(r, v))
  if (code.length < 2) return null
  const [screen, give] = code

  // --- don : variable, espèces, niveau
  const gc = thumbCalls(r.rom, give, 120).calls
  const varCall = gc.find((c) => c.args[0] !== null && c.args[0] >= 0x4000 && c.args[0] < 0x4100)
  const levelCall = gc.find((c) => c.args[1] !== null && c.args[1] >= 1 && c.args[1] <= 100 && c.args[2] === 0)
  if (!varCall || !levelCall) return null
  const getStarter = gc[gc.indexOf(varCall) + 1]?.target
  const table = getStarter ? romLiterals(r.rom, getStarter, 12).find((v) => isData(r, v)) : undefined
  if (table === undefined) return null
  const order = findDexOrder(r)
  const starters = [0, 1, 2].map((i) => nationalOf(order, r.u16(r.off(table) + i * 2)))
  if (starters.some((s) => s <= 0)) return null
  const foe = firstBattleFoe(r, levelCall.target)
  if (!foe) return null

  // --- écran : décor, palettes, feuilles, gabarits
  const sc = thumbCalls(r.rom, screen, 600).calls
  const lz = sc.filter((c) => isData(r, c.args[0]) && c.args[1] !== null && c.args[1] >>> 24 === 6)
  const gfx = lz.find((c) => c.args[1] === VRAM)?.args[0]
  const maps = lz.filter((c) => c.args[1] !== VRAM).map((c) => c.args[0] as number)
  const palCall = sc.find((c) => isData(r, c.args[0]) && c.args[1] === 0 && c.args[2] !== null && c.args[2] >= 0x20)
  const hand = sc.find((c) => isData(r, c.args[0]) && c.args[1] === 120 && c.args[2] === 56)
  if (gfx === undefined || gfx === null || maps.length < 2 || !palCall || !hand) return null
  const bgPal = Array.from({ length: (palCall.args[2] as number) / 2 }, (_, i) => r.u16(r.off(palCall.args[0] as number) + i * 2) & 0x7fff)
  const tiles = decompressLz77(r.rom, r.off(gfx))
  // grilles dans l'ordre de chargement (sac puis herbe) : l'herbe au fond, le sac par-dessus
  const layers = maps.map((m) => drawBg(tiles, decompressLz77(r.rom, r.off(m)), bgPal, true))
  const bg = Buffer.alloc(SCREEN_W * SCREEN_H * 4)
  for (let i = 0; i < SCREEN_W * SCREEN_H; i++) setColor(bg, i * 4, bgPal[0])
  for (const layer of [...layers].reverse()) for (let i = 0; i < layer.length; i += 4) if (layer[i + 3]) layer.copy(bg, i, i, i + 4)

  // feuilles compressées { données, taille, tag } et palettes { données, tag } (liste finie par un pointeur nul)
  const lits = romLiterals(r.rom, screen, 600).filter((v) => isData(r, v))
  const sheets = new Map<number, Uint8Array>()
  const pals = new Map<number, number[]>()
  for (const v of lits) {
    const o = r.off(v)
    if (isData(r, r.u32(o)) && r.u16(o + 4) >= 0x80 && r.u16(o + 4) <= 0x2000 && r.u8(r.off(r.u32(o))) === 0x10 && sc.some((c) => c.args[0] === v))
      sheets.set(r.u16(o + 6), decompressLz77(r.rom, r.off(r.u32(o))))
  }
  for (const v of lits) {
    const list: [number, number[]][] = []
    for (let o = r.off(v); isData(r, r.u32(o)) && list.length < 8; o += 8) list.push([r.u16(o + 4), colors(r, r.u32(o))])
    if (!pals.size && list.some(([tag]) => sheets.has(tag))) for (const [tag, c] of list) pals.set(tag, c)
  }
  const handT = readTemplate(r, hand.args[0] as number)
  if (!handT || !sheets.has(handT.tileTag) || !pals.has(handT.palTag)) return null
  // balles : un autre gabarit sur la même feuille ; positions : 3 couples (x, y) juste chargés avec lui
  const ballAt = lits.findIndex((v) => v !== hand.args[0] && readTemplate(r, v)?.tileTag === handT.tileTag)
  if (ballAt < 0) return null
  const ballPtr = lits[ballAt]
  const coordsPtr = lits.slice(ballAt + 1).find((v) => [0, 1, 2].every((i) => r.u8(r.off(v) + i * 2) >= 16 && r.u8(r.off(v) + i * 2) <= 224 && r.u8(r.off(v) + i * 2 + 1) >= 16 && r.u8(r.off(v) + i * 2 + 1) <= 144))
  if (coordsPtr === undefined) return null
  const balls = [0, 1, 2].map((i) => [r.u8(r.off(coordsPtr) + i * 2), r.u8(r.off(coordsPtr) + i * 2 + 1)] as [number, number])
  // cercle : gabarit voisin de celui des balles, sur l'autre feuille
  const circleTag = [...sheets.keys()].find((t) => t !== handT.tileTag)
  let circlePtr: number | null = null
  for (let o = r.off(ballPtr) - 0x60; o <= r.off(ballPtr) + 0x60 && circlePtr === null; o += 4)
    if (r.u16(o) === circleTag && pals.has(r.u16(o + 2)) && isData(r, r.u32(o + 4)) && isData(r, r.u32(o + 8)) && readTemplate(r, o + BASE)) circlePtr = o + BASE

  const files: { name: string; data: Buffer }[] = [{ name: 'starter-bg.png', data: encodePngRgba(SCREEN_W, SCREEN_H, bg) }]
  const sprite = (name: string, ptr: number, anims: number): StarterSprite | null => {
    const t = readTemplate(r, ptr)
    const sheet = t && sheets.get(t.tileTag)
    const pal = t && pals.get(t.palTag)
    if (!t || !sheet || !pal) return null
    const frames = animFrames(r, r.u32(r.off(ptr) + 8), anims)
    const tilesUsed = [...new Set(frames.flat().map((x) => x.tile))]
    const strip = Buffer.alloc(t.w * tilesUsed.length * t.h * 4)
    tilesUsed.forEach((tile, i) => drawSprite(strip, t.w * tilesUsed.length, i * t.w, sheet, tile, t.w, t.h, pal))
    files.push({ name: `starter-${name}.png`, data: encodePngRgba(t.w * tilesUsed.length, t.h, strip) })
    return { w: t.w, h: t.h, file: `starter-${name}.png`, anims: frames.map((a) => a.map((x) => ({ i: tilesUsed.indexOf(x.tile), d: x.d }))) }
  }
  const handS = sprite('hand', hand.args[0] as number, 1)
  const ballS = sprite('ball', ballPtr, 2)
  const circleS = circlePtr !== null ? sprite('circle', circlePtr, 1) : null
  if (!handS || !ballS || !circleS) return null

  // textes : « Seko en danger » (1re tâche), puis la confirmation du choix
  const task = sc.find((c) => isThumb(r, c.args[0]) && c.args[1] === 0 && c.args[0] !== screen)?.args[0]
  const texts = task ? taskTexts(r, task, screen) : []
  return {
    meta: { firstBattle: { species: nationalOf(order, foe.species), level: foe.level }, starters, level: levelCall.args[1] as number, starterVar: varCall.args[0] as number, balls, hand: [120, 56], sprites: { hand: handS, ball: ballS, circle: circleS }, texts },
    files
  }
}
