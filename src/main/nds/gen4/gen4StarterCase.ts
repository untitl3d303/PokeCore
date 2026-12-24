// La mallette des trois Balls de Platine : modèles, animations, curseur, cadre et phrases lus dans la ROM du joueur.
import { canvas, cut, inkBox, type Img } from '../../../shared/dsImg'
import { parseAnim } from '../../../shared/ds3d/anim'
import { parseBmd, type DsModel } from '../../../shared/ds3d/mdl0'
import { CASE_H, CASE_W, type StarterArt, type StarterBall, type StarterCaseData } from '../../../shared/starterCase'
import { unpacked, type NdsRom } from '../ndsRom'
import { monFrames } from './gen4BattleMons'
import { drawScene, shot, topOf, type Place, type Shot, type View } from './gen4StarterRender'
import { ARCHIVES } from './gen4Maps'
import { openGen4Sound } from './gen4Sound'
import { readGen4Text } from './gen4Text'
import { archive, cellImage, chars, paint, palette } from './gen4UiGfx'

const MEMBERS = 18
const KINDS = { 0: 'BCA0', 1: 'BMD0', 2: 'BCA0', 3: 'BMD0', 4: 'BCA0', 5: 'BMD0', 6: 'BCA0', 7: 'BMD0', 8: 'BMD0', 9: 'BMD0', 10: 'RGCN', 11: 'RLCN', 12: 'RECN', 14: 'RGCN', 15: 'RLCN' }
const TEXT_BANK = 360
const TEXT_LINES = 8
const FAR: View = { elevation: 30, distance: 300, targetZ: 0 }
const NEAR: View = { elevation: 50, distance: 200, targetZ: 36 }
const ZOOM_STEPS = 6
const GROUND: Place = { at: [0, -28, 40], scale: [3.5, 1, 3.5], turn: true }
const BALLS: [number, number, number][] = [[-44, -4, 32], [0, -4, 62], [38, -4, 26]]
const STEP = 2 // une image d'animation sur deux
const HEADROOM = 3 // marge au-dessus de la mallette pendant l'ouverture

const png = (b: Buffer): Buffer => unpacked(b)

function model(data: Buffer, anim?: Buffer, frame = 0): DsModel {
  const a = anim ? parseAnim(png(anim)) : null
  const m = parseBmd(png(data), a?.kind === 'joint' ? { pose: a.at(frame) } : {})
  if (!m) throw new Error('modèle de la mallette illisible')
  return m
}
const framesOf = (anim: Buffer): number => {
  const a = parseAnim(png(anim))
  if (a?.kind !== 'joint') throw new Error('animation de la mallette illisible')
  return a.frames
}

// cadre rond : 128x128, quatre bits par pixel, rangé ligne après ligne (et non en tuiles)
function ringImage(charBlob: Buffer, pal: Uint8Array): Img {
  const data = chars(charBlob)
  const side = 128
  const px = new Uint8Array(side * side)
  for (let i = 0; i < px.length; i++) px[i] = ((data[i >> 1] ?? 0) >> ((i & 1) * 4)) & 15
  return paint(px, side, pal)
}

function textLines(rom: NdsRom): string[] {
  const bank = rom.narc(ARCHIVES.text)[TEXT_BANK]
  const lines = bank ? readGen4Text(bank).map((s) => s.replace(/\{[0-9a-f]{4}(:[^}]*)?\}/gi, '')) : []
  if (lines.length !== TEXT_LINES || [0, 1, 2, 3, 7].some((i) => lines[i].trim().length < 8)) throw new Error('phrases du choix introuvables')
  return lines
}

function readArt(rom: NdsRom, dex: number[]): StarterArt<Img> {
  const arc = archive(rom, ['ev_pokeselect.narc'], MEMBERS, KINDS)
  const ground = model(arc[9])
  const openCase = model(arc[8])
  const balls = [3, 5, 7].map((n) => model(arc[n]))
  const scene = (view: View, what: (s: Shot) => void): Shot => {
    const s = shot(CASE_W, CASE_H)
    drawScene(s, view, ground, GROUND)
    what(s)
    return s
  }
  const full = (view: View): Img => scene(view, (s) => {
    drawScene(s, view, openCase)
    balls.forEach((b, i) => drawScene(s, view, b, { at: BALLS[i] }))
  }).img

  const length = framesOf(arc[0])
  const lids = Array.from({ length: Math.ceil(length / STEP) }, (_, i) => model(arc[1], arc[0], i * STEP))
  // la poignée de la mallette fermée dépasse de l'écran : l'image descend juste ce qu'il faut, puis remonte pendant l'ouverture
  const over = lids.map((m) => Math.max(0, Math.ceil(HEADROOM - topOf(CASE_H, FAR, m))))
  const open = lids.map((m, i) => {
    const eased = Math.round(over[0] * (1 - i / Math.max(1, lids.length - 1)))
    const view = { ...FAR, drop: Math.max(eased, ...over.slice(i)) }
    return scene(view, (s) => drawScene(s, view, m)).img
  })
  const zoom = Array.from({ length: ZOOM_STEPS + 1 }, (_, i) => {
    const mix = (a: number, b: number): number => a + ((b - a) * i) / ZOOM_STEPS
    return full({ elevation: mix(FAR.elevation, NEAR.elevation), distance: mix(FAR.distance, NEAR.distance), targetZ: mix(FAR.targetZ, NEAR.targetZ) })
  })

  const base = scene(NEAR, (s) => drawScene(s, NEAR, openCase))
  // chaque Ball seule, cachée là où la mallette est devant elle
  const ball = (n: number): StarterBall<Img> => {
    const data = arc[3 + n * 2]
    const anim = arc[2 + n * 2]
    const layers: Img[] = []
    for (let f = 0; f < framesOf(anim); f += STEP) {
      const s: Shot = { img: canvas(CASE_W, CASE_H), depth: base.depth.slice() }
      drawScene(s, NEAR, model(data, anim, f), { at: BALLS[n] })
      layers.push(s.img)
    }
    const boxes = layers.map(inkBox).filter((b) => b.w > 0 && b.h > 0)
    if (!boxes.length) throw new Error('Ball invisible')
    const x = Math.min(...boxes.map((b) => b.x))
    const y = Math.min(...boxes.map((b) => b.y))
    const w = Math.max(...boxes.map((b) => b.x + b.w)) - x
    const h = Math.max(...boxes.map((b) => b.y + b.h)) - y
    return { x, y, frames: layers.map((l) => cut(l, x, y, w, h)) }
  }

  const creatures = dex.map((num) => {
    const f = monFrames(rom, num, false)
    if (!f) throw new Error('image de créature absente')
    return { width: f[0].width, height: f[0].height, rgba: f[0].rgba }
  })
  return {
    open,
    zoom,
    base: base.img,
    balls: [0, 1, 2].map(ball),
    cursor: cellImage(png(arc[12]), png(arc[10]), palette(png(arc[11]))),
    ring: ringImage(png(arc[14]), palette(png(arc[15]))),
    creatures
  }
}

/** `dex` : créatures réellement proposées ; `swapped` : celles remplacées au hasard. null = ROM illisible ici. */
export function buildStarterCase(rom: NdsRom, dex: number[], names: string[], swapped: boolean[]): StarterCaseData<Img> | null {
  try {
    const t = textLines(rom)
    const sound = openGen4Sound(rom)
    const id = (name: string): number => sound?.id(name) ?? -1
    return {
      art: readArt(rom, dex),
      intro: [t[0], t[7]],
      asks: [0, 1, 2].map((i) => (swapped[i] ? null : t[1 + i])),
      names,
      dex,
      sounds: { open: id('SEQ_SE_DP_BAG_030'), move: id('SEQ_SE_DP_SELECT') }
    }
  } catch (e) {
    console.warn('mallette de départ illisible', e)
    return null
  }
}
