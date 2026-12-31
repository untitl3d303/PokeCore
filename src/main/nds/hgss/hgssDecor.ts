// Retouches de décor des arènes de Johto, dessinées depuis les modèles de la ROM : ascenseur de Mauville, chute
// d'Irisia coupée par le treuil, bougies et obscurité de Rosalia, chariot d'Écorcia. Tableau des héros déguisés.
// Zones reconnues par leur nom interne, objets par le nom de leur modèle.
import type { JohtoDecor, DecorPatch, DecorPiece } from '../../../shared/johtoDecor'
import { johtoWeb, upperFloor } from './johtoWebRom'
import { VIOLET_PLATE, violetFloors } from './hgssViolet'
import { johtoDen } from './hgssDenRom'
import { johtoWalls } from './johtoWallsRom'
import { johtoArrows, johtoTraps, johtoWing } from './johtoPropsRom'
import { johtoGenerators } from './hgssGenerators'
import { SAFARI_ZONE } from '../../../shared/johtoSafari'
import { ROM_BASE, type ScriptIR } from '../../../shared/scriptIr'
import { encodePngRgba } from '../../png'
import type { NdsRom } from '../ndsRom'
import { areaOf, posedModel } from '../gen4/gen4Area'
import { drawScene, instances, type Instance } from '../gen4/gen4AnimBlock'
import { LIFT, blockAltitude } from '../gen4/gen4Heights'
import { readMatrix, readZoneHeaders } from '../gen4/gen4Maps'
import { makeCanvas, type Canvas } from '../gen4/gen4Raster'
import { npcSheet } from '../gen4/sinnohSheets'
import { modelName } from '../gen4/gen4TileAnim'
import { zoneBlocks } from '../gen4/gen4Zone'
import { readHgssZones } from './hgssMaps'
import type { SpriteSheet } from '../../../shared/maps'

export const COSTUME_SHEET = 1150 // planche du héros en tenue Rocket
const COSTUME_LOOK = [258, 259] // héros, héroïne

// une retouche illisible ne doit pas empêcher d'entrer sur la carte
function safe<T>(what: string, read: () => T, none: T): T {
  try {
    return read()
  } catch (e) {
    console.error(`[johto] ${what} illisible :`, e)
    return none
  }
}

export const johtoCostume = (rom: NdsRom, girl: boolean): Record<number, SpriteSheet> => safe<Record<number, SpriteSheet>>('tenue Rocket', (): Record<number, SpriteSheet> => {
  const sheet = npcSheet(rom, COSTUME_LOOK[girl ? 1 : 0])
  return sheet ? { [COSTUME_SHEET]: sheet } : {}
}, {})

export interface Block { list: Instance[]; x0: number; y0: number; area: number }

// les blocs d'une zone, chacun avec ce qui y est posé
export function blocksOf(rom: NdsRom, zone: number): Block[] {
  const header = readZoneHeaders(rom)[zone]
  const m = readMatrix(rom, header.matrix)
  return zoneBlocks(m, zone).map((b) => {
    const i = b.z * m.width + b.x
    const list = instances(rom, m.lands[i], header.area, b.x * 512 + 256, b.z * 512 + 256, blockAltitude(m.altitudes?.[i]))
    return { list, x0: b.x * 512, y0: b.z * 512, area: header.area }
  })
}

// la retouche tient dans le premier bloc (salles d'un seul tenant)
export const blockOf = (rom: NdsRom, zone: number): Block => blocksOf(rom, zone)[0]

/** Numéro du modèle qui porte ce nom parmi les objets de cette zone. */
export function modelId(rom: NdsRom, area: number, name: string): number {
  return rom.narc(areaOf(rom, area).build).findIndex((f) => f.length > 64 && modelName(f) === name)
}

// l'objet seul, à une place du monde
export function placed(rom: NdsRom, b: Block, id: number, pos: [number, number, number]): Instance | null {
  const model = id < 0 ? null : posedModel(rom, b.area, id, 'rest', undefined)
  return model ? { p: { model, pos, scale: [1, 1, 1], terrain: false, prop: id }, pos, area: b.area, motion: null } : null
}

export function draw(rom: NdsRom, b: Block, list: Instance[]): Canvas {
  const c = makeCanvas(b.x0, b.y0, 512, 512)
  drawScene(rom, c, list)
  return c
}

/** Rectangle des pixels où `after` diffère de `before`, avec les couleurs de `after`. */
export function changed(before: Uint8Array, after: Uint8Array, width: number): DecorPatch | undefined {
  const height = after.length / 4 / width
  const differs: number[] = []
  let [x0, y0, x1, y1] = [width, height, -1, -1]
  for (let p = 0; p < after.length; p += 4) {
    if (before[p] === after[p] && before[p + 1] === after[p + 1] && before[p + 2] === after[p + 2] && before[p + 3] === after[p + 3]) continue
    differs.push(p)
    const x = (p / 4) % width
    const y = Math.floor(p / 4 / width)
    ;[x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)]
  }
  if (!differs.length) return undefined
  const w = x1 - x0 + 1
  const h = y1 - y0 + 1
  const out = Buffer.alloc(w * h * 4)
  for (const p of differs) {
    const to = ((Math.floor(p / 4 / width) - y0) * w + ((p / 4) % width) - x0) * 4
    out.set(after.subarray(p, p + 4), to)
  }
  return { x: x0, y: y0, w, h, pngBase64: encodePngRgba(w, h, out).toString('base64') }
}

export function piece(rom: NdsRom, b: Block, id: number, model?: Instance['p']['model']): DecorPiece | undefined {
  let one = placed(rom, b, id, [b.x0 + 256, 0, b.y0 + 256])
  if (!one) return undefined
  if (model) one = { ...one, p: { ...one.p, model } } // une autre pose que le repos
  const full = draw(rom, b, [one]).color
  const got = changed(new Uint8Array(full.length), full, 512)
  return got && { w: got.w, h: got.h, ax: 256 - got.x, ay: 256 - got.y, pngBase64: got.pngBase64 }
}

interface People {
  objects: { localId: number; script: number; trainer?: boolean }[]
  coords?: { x: number; y: number }[]
  scriptIr: ScriptIR
}

// les médiums de Rosalia et le drapeau qui dit chacun battu
function candles(people: People): { localId: number; flag: number }[] {
  return people.objects.flatMap((o) => {
    const battle = o.trainer ? people.scriptIr.scripts[String(o.script - ROM_BASE)]?.find((i) => i[0] === 'trainerbattle') : undefined
    return battle ? [{ localId: o.localId, flag: 0x500 + (battle[2] as number) }] : []
  })
}

// Carmin : les deux objets animés de la salle sont les barrières (celle du bas d'abord) ; pour chacune, le
// rectangle qu'elle couvre, redessiné sans elle.
function gateFloors(rom: NdsRom, b: Block): (DecorPatch | undefined)[] {
  const all = draw(rom, b, b.list).color
  return b.list.filter((i) => i.motion).sort((x, y) => y.pos[2] - x.pos[2]).map((gate) => {
    const bare = draw(rom, b, b.list.filter((i) => i !== gate)).color
    const box = changed(all, bare, 512)
    if (!box) return undefined
    const out = Buffer.alloc(box.w * box.h * 4)
    for (let y = 0; y < box.h; y++) out.set(bare.subarray(((box.y + y) * 512 + box.x) * 4, ((box.y + y) * 512 + box.x + box.w) * 4), y * box.w * 4)
    return { ...box, pngBase64: encodePngRgba(box.w, box.h, out).toString('base64') }
  })
}

export const johtoDecor = (rom: NdsRom, zone: number, people: People | null): JohtoDecor | undefined =>
  safe('décor', () => decorOf(rom, zone, people), undefined)

function decorOf(rom: NdsRom, zone: number, people: People | null): JohtoDecor | undefined {
  const name = readHgssZones(rom)[zone]?.name
  if (zone === SAFARI_ZONE) return { park: true } // Blocs posés : la fenêtre les demande
  if (name === 'T08GYM0101') return { walls: johtoWalls(rom) }
  if (name === 'T02GYM0101') return { props: johtoArrows(rom) } // Jadielle : dalles qui s'allument
  if (name === 'D35R0102') return { props: johtoTraps(rom) } // Repaire Rocket : pièges et alarme
  if (name === 'D35R0103') return { props: johtoGenerators(rom, blocksOf(rom, zone)) }
  if (name === 'D17R0101' || name === 'D40R0104') return { props: johtoWing(rom, name === 'D17R0101' ? 0 : 1) }
  if (name === 'T30GYM0101' && people) return { den: johtoDen(rom, zone, people.coords ?? []) }
  if (name === 'T06GYM0101') return { gates: gateFloors(rom, blockOf(rom, zone)) }
  if (name === 'T22GYM0101') {
    const b = blockOf(rom, zone)
    const upper = upperFloor(rom, b)
    // le jeu pose le plateau lui-même, au-dessus de la fosse
    const lift = placed(rom, b, modelId(rom, b.area, 'gym01_lift'), [b.x0 + VIOLET_PLATE.x, VIOLET_PLATE.y, b.y0 + VIOLET_PLATE.z])
    return lift ? { lift: changed(draw(rom, b, b.list).color, draw(rom, b, [...b.list, lift]).color, 512), upper, floors: violetFloors(rom, zone) } : undefined
  }
  if (name === 'T24GYM0101') {
    const b = blockOf(rom, zone)
    const fall = modelId(rom, b.area, 'mg06_fl1')
    const rest = b.list.filter((i) => i.p.prop !== fall)
    return { dry: changed(draw(rom, b, b.list).color, draw(rom, b, rest).color, 512) }
  }
  if (name === 'T23GYM0102') {
    return { web: johtoWeb(rom, blockOf(rom, zone)) }
  }
  if (name === 'T27GYM0101' && people) {
    const blocks = blocksOf(rom, zone)
    const [first] = blocks
    const lights = blocks.flatMap((b) => b.list
      .filter((i) => i.p.prop !== undefined && /^g04_light/.test(modelName(rom.narc(areaOf(rom, b.area).build)[i.p.prop])))
      .map((i): [number, number] => [Math.round(i.pos[0] - first.x0), Math.round(i.pos[2] - first.y0 - LIFT * i.pos[1])]))
    return { dark: { lights, candles: candles(people) } }
  }
  return undefined
}
