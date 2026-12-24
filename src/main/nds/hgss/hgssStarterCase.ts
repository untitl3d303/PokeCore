// La machine aux trois Balls du labo d'Orme : modèles, animations, rond et phrases lus dans la ROM HeartGold.
import { canvas, cut, inkBox, type Img } from '../../../shared/dsImg'
import { parseAnim } from '../../../shared/ds3d/anim'
import { parseBmd, type DsModel } from '../../../shared/ds3d/mdl0'
import { CASE_H, CASE_W } from '../../../shared/starterCase'
import type { JohtoCaseArt, JohtoCaseData } from '../../../shared/johtoStarterCase'
import { monFrames } from '../gen4/gen4BattleMons'
import { openGen4Sound } from '../gen4/gen4Sound'
import { drawScene, shot, type Shot, type View } from '../gen4/gen4StarterRender'
import { readGen4Text } from '../gen4/gen4Text'
import { archive, chars, drawScreen, palette, readScreen } from '../gen4/gen4UiGfx'
import { unpacked, type NdsRom } from '../ndsRom'

const ARCHIVE = 'a/0/8/2'
const MEMBERS = 18
// quatre modèles, trois mouvements, les lumières, puis les fonds à plat
const KINDS = { 0: 'BMD0', 1: 'BMD0', 2: 'BMD0', 3: 'BMD0', 4: 'BCA0', 5: 'BCA0', 6: 'BCA0', 7: 'BTA0', 15: 'RLCN', 16: 'RGCN', 17: 'RCSN' }
const TEXT_BANK = 190
const TEXT_LINES = 9

const TARGET_Y = 15
const DROP = -8 // machine remontée : la Ball de devant reste au-dessus de la boîte de texte
const FAR: View = { elevation: 49.57, distance: 100, targetZ: 14, halfFov: 24.8, drop: DROP }
const NEAR: View = { elevation: 30.76, distance: 60, targetZ: 12, halfFov: 22.7, drop: DROP }
const TILT = (-30.76 * Math.PI) / 180
const BALL_AT: V3 = [0, 14, 32]
const PIVOT_Y = 27.453
const THIRD = (2 * Math.PI) / 3
const TURN_STEPS = 8
const ZOOM_STEPS = 6
const SMALL_WOBBLE = 80 // à partir de cette image, la Ball ne fait plus que sursauter
const ROCK_STEP = 3
const OPEN_FRAMES = 40
const RING_R = 76
const RING_AT: [number, number] = [128, 104]

type V3 = [number, number, number]
type Move = (v: V3) => V3

const turnY = (a: number): Move => ([x, y, z]) => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)]
const turnX = (a: number): Move => ([x, y, z]) => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)]
const shift = (d: V3): Move => ([x, y, z]) => [x + d[0], y + d[1], z + d[2]]

/** Modèle déplacé sommet par sommet (le dessin ne sait faire qu'un demi-tour). */
function moved(model: DsModel, ...moves: Move[]): DsModel {
  return {
    ...model,
    parts: model.parts.map((p) => {
      const pos = new Float32Array(p.pos.length)
      for (let i = 0; i < pos.length; i += 3) pos.set(moves.reduce((v, m) => m(v), [p.pos[i], p.pos[i + 1], p.pos[i + 2]] as V3), i)
      return { ...p, pos }
    })
  }
}

function readArt(rom: NdsRom, dex: number[]): { art: JohtoCaseArt<Img>; spots: { x: number; y: number }[] } {
  const arc = archive(rom, [ARCHIVE], MEMBERS, KINDS).map((b) => unpacked(b))
  const model = (n: number, anim?: number, frame = 0): DsModel => {
    const a = anim === undefined ? null : parseAnim(arc[anim])
    if (anim !== undefined && a?.kind !== 'joint') throw new Error('animation de la machine illisible')
    const m = parseBmd(arc[n], a?.kind === 'joint' ? { pose: a.at(Math.min(frame, a.frames - 1)) } : {})
    if (!m) throw new Error('modèle de la machine illisible')
    return m
  }
  const frames = (n: number): number => parseAnim(arc[n])!.frames
  const table = model(0)
  const turntable = model(1)
  const ball = model(2)

  // la Ball à sa place (0 devant, 1 à droite, 2 à gauche), la machine tournée de `turn`, penchée de `tilt`
  const place = (m: DsModel, slot: number, turn: number, tilt = 0): DsModel => {
    const angle = slot * THIRD
    let at = turnY(angle)(BALL_AT)
    if (slot === 0 && tilt) {
      const arm = turnX(tilt)([0, BALL_AT[1] - PIVOT_Y, 0])
      at = [at[0], PIVOT_Y + arm[1], at[2] + arm[2]]
    }
    return moved(m, turnY(angle), turnX(slot === 0 ? tilt : 0), shift(at), turnY(turn), shift([0, -TARGET_Y, 0]))
  }
  const low = shift([0, -TARGET_Y, 0])
  const still = moved(table, low)
  // table, plateau et les Balls demandées
  const scene = (view: View, turn: number, slots: number[], tilt = 0): Shot => {
    const s = shot(CASE_W, CASE_H)
    drawScene(s, view, still)
    drawScene(s, view, moved(turntable, turnY(turn), low))
    for (const i of slots) drawScene(s, view, place(ball, i, turn, tilt))
    return s
  }
  const over = (from: Shot, view: View, ...what: DsModel[]): Img => {
    const s: Shot = { img: { ...from.img, rgba: from.img.rgba.slice() }, depth: from.depth.slice() }
    for (const m of what) drawScene(s, view, m)
    return s.img
  }

  const base = scene(FAR, 0, [1, 2])
  const rock = (f: number): DsModel => model(2, 6, f)
  const layers = Array.from({ length: Math.ceil(frames(6) / ROCK_STEP) }, (_, i) => {
    const s: Shot = { img: canvas(CASE_W, CASE_H), depth: base.depth.slice() }
    drawScene(s, FAR, place(rock(i * ROCK_STEP), 0, 0))
    return s.img
  })
  const boxes = layers.map(inkBox).filter((b) => b.w > 0 && b.h > 0)
  if (!boxes.length) throw new Error('Ball invisible')
  const x = Math.min(...boxes.map((b) => b.x))
  const y = Math.min(...boxes.map((b) => b.y))
  const w = Math.max(...boxes.map((b) => b.x + b.w)) - x
  const h = Math.max(...boxes.map((b) => b.y + b.h)) - y

  const turn = Array.from({ length: TURN_STEPS + 1 }, (_, i) => scene(FAR, (THIRD * i) / TURN_STEPS, [0, 1, 2]).img)
  const zoom = Array.from({ length: ZOOM_STEPS + 1 }, (_, i) => {
    const t = i / ZOOM_STEPS
    const mix = (a: number, b: number): number => a + (b - a) * t
    const view = { elevation: mix(FAR.elevation, NEAR.elevation), distance: mix(FAR.distance, NEAR.distance), targetZ: mix(FAR.targetZ, NEAR.targetZ), halfFov: mix(FAR.halfFov!, NEAR.halfFov!), drop: DROP }
    return scene(view, 0, [0, 1, 2], TILT * t).img
  })
  const close = scene(NEAR, 0, [1, 2])
  const confirm = Array.from({ length: Math.ceil((frames(6) - SMALL_WOBBLE) / ROCK_STEP) }, (_, i) => over(close, NEAR, place(rock(SMALL_WOBBLE + i * ROCK_STEP), 0, 0, TILT)))
  // la caméra recule pendant que la Ball s'ouvre
  const flare = shift([BALL_AT[0], BALL_AT[1] - TARGET_Y, BALL_AT[2]])
  const open = Array.from({ length: OPEN_FRAMES / 2 }, (_, i) => {
    const t = Math.min(1, (i * 2) / 8)
    const mix = (a: number, b: number): number => a + (b - a) * t
    const view = { elevation: mix(NEAR.elevation, FAR.elevation), distance: mix(NEAR.distance, FAR.distance), targetZ: mix(NEAR.targetZ, FAR.targetZ), halfFov: mix(NEAR.halfFov!, FAR.halfFov!), drop: DROP }
    return over(scene(view, 0, [1, 2]), view, place(model(2, 5, i * 2), 0, 0, TILT), moved(model(3, 4, i * 2), flare))
  })

  const spots = [0, 1, 2].map((i) => {
    const s = shot(CASE_W, CASE_H)
    drawScene(s, FAR, place(ball, i, 0))
    const b = inkBox(s.img)
    return { x: Math.round(b.x + b.w / 2), y: Math.round(b.y + b.h / 2) }
  })

  const creatures = dex.map((num) => {
    const f = monFrames(rom, num, false)
    if (!f) throw new Error('image de créature absente')
    return { width: f[0].width, height: f[0].height, rgba: f[0].rgba }
  })
  return {
    art: {
      base: base.img,
      front: { x, y, frames: layers.map((l) => cut(l, x, y, w, h)) },
      turn,
      zoom,
      confirm,
      open,
      ring: ringImage(arc),
      creatures
    },
    spots
  }
}

// le rond qui encadre la créature : un fond à plat dont on ne garde que le disque
function ringImage(arc: Buffer[]): Img {
  const full = drawScreen(canvas(256, 192), readScreen(arc[17]), { chars: chars(arc[16]), pal: palette(arc[15]) })
  const disc = cut(full, RING_AT[0] - RING_R, RING_AT[1] - RING_R, RING_R * 2, RING_R * 2)
  for (let y = 0; y < disc.height; y++)
    for (let x = 0; x < disc.width; x++)
    {
      const o = (y * disc.width + x) * 4
      const r = Math.hypot(x + 0.5 - RING_R, y + 0.5 - RING_R)
      if (r > RING_R - 1) disc.rgba[o + 3] = 0
      else if (r < RING_R - 6) disc.rgba.set([255, 255, 255, 190], o) // l'intérieur, que la console laisse voir au travers
    }
  return disc
}

function textLines(rom: NdsRom): string[] {
  const bank = rom.narc('msgdata/pl_msg.narc')[TEXT_BANK]
  const lines = bank ? readGen4Text(bank).map((s) => s.replace(/\{[0-9a-f]{4}(:[^}]*)?\}/gi, '')) : []
  if (lines.length !== TEXT_LINES || lines.slice(0, 7).some((l) => l.trim().length < 8)) throw new Error('phrases du choix introuvables')
  return lines
}

/** `dex` : créatures réellement proposées ; `swapped` : celles remplacées au hasard. null = ROM illisible ici. */
export function buildJohtoStarterCase(rom: NdsRom, dex: number[], names: string[], swapped: boolean[]): JohtoCaseData<Img> | null {
  try {
    const t = textLines(rom)
    const sound = openGen4Sound(rom)
    const id = (name: string): number => sound?.id(name) ?? -1
    const pick = (from: number): (string | null)[] => [0, 1, 2].map((i) => (swapped[i] ? null : t[from + i]))
    return {
      ...readArt(rom, dex),
      intro: t[0],
      looks: pick(4),
      asks: pick(1),
      names,
      dex,
      sounds: { turn: id('SEQ_SE_DP_DOOR10'), move: id('SEQ_SE_DP_SELECT'), choose: id('SEQ_SE_DP_BOX01'), open: id('SEQ_SE_DP_W025') }
    }
  } catch (e) {
    console.warn('machine des Balls illisible', e)
    return null
  }
}
