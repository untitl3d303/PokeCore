// Ruines des Abysses (zones 241 à 248) et leurs quatre fosses dans la Baie Vaguelone (240). Le code du jeu fait tout sans
// script : la plongée, le compte des pas, les inscriptions lues avec A, les dalles de Flash et de Force. Les fosses, les
// nombres de pas et les dalles se retrouvent dans les modules de code par leur forme.
import type { BgEvent, CoordEvent } from '../../../shared/mapEvents'
import type { ObjectEvent } from '../../../shared/maps'
import { ROM_BASE, type IrInstr } from '../../../shared/scriptIr'
import { unysFlag, unysVar } from '../../../shared/unysFlags'
import { UNYS_DIVE_X, UNYS_DIVE_Y, UNYS_RUIN_STEPS, type UnysRuinMove, type UnysRuins } from '../../../shared/unysRuins'
import type { NdsRom } from '../ndsRom'
import { readGen5Modules } from './gen5Code'
import type { Gen5Events, Gen5Trigger } from './gen5Events'
import { readGen5Zones } from './gen5Zones'
import { unysCorner, unysLanding, unysRailLanding } from './unysLanding'
import type { UnysFrame } from './unysMap'
import type { Family, Flow, Landing } from './unysOpKit'

const BAY = 240
const RAILS = [241, 242, 243, 244] // galeries d'arrivée, une par fosse
const INSIDE = [245, 246, 247, 248]
const SCRIPTS = 25900 * 0x10000 // adresses à nous
const DIVE = [10011, 10012] // « plonger ? » avec A, puis depuis l'équipe
const FLASH = [10013, 10476] // « X utilise Flash », puis le mur
const STRENGTH = [10014, 10477]
const FLASH_FLAG = 215 // posés par les scripts du mur
const STRENGTH_FLAG = 214
const PRESS = 6 // genre de déclencheur lu avec A, et non en marchant
const BLOCK_MODEL = 185 // habitant invisible qui barre : ses deux premiers réglages sont sa largeur et sa hauteur
const MUTE = 2000 // numéro de script qui veut dire « on ne lui parle pas »
const PARTS = 220 // numéros des cases ajoutées au barrage
const PIT = 3 // côté d'une fosse

/** Numéros de scripts communs que la zone doit traduire en plus des siens. */
export function unysRuinIds(zone: number): number[] {
  if (zone === BAY) return DIVE
  if (!INSIDE.includes(zone) && !RAILS.includes(zone)) return []
  return [10470, 10471, 10472, 10473, 10474, 10475, ...DIVE, ...(zone === 246 ? FLASH : zone === 247 ? STRENGTH : [])]
}

/** Commandes du module : 200 plongée (0 descendre, 1 remonter, 2 être emporté), 1000 effet sous l'eau, 1001 nombre de pas. */
export const unysRuinOps: Family = (c, x): Flow | null => {
  if (c.id === 200) {
    x.push(['call', ROM_BASE + SCRIPTS + Math.min(c.args[0], 2)])
    return 'next'
  }
  if (x.plugin !== 5) return null
  // l'effet visuel n'est pas fait ; le compte des pas repart en sortant des salles (les galeries le lancent)
  if (c.id === 1000) {
    if (RAILS.includes(x.zone)) x.push(['setvar', UNYS_RUIN_STEPS, 0])
    return 'next'
  }
  if (c.id !== 1001) return null
  x.push(['copyvar', unysVar(c.args[0]), UNYS_RUIN_STEPS])
  return 'next'
}

export interface RuinCode {
  pits: { x: number; z: number; zone: number }[] // coin de la fosse, cases de la matrice
  steps: [number, number][] // [pas, script]
  slabs: { x: number; z: number; w: number; h: number }[] // Flash, puis Force
}

/** Les trois tables dans un module : fosses {240, x, z, zone}, pas {nombre, script}, dalles {x, z, demi-largeur, demi-hauteur}. */
export function findRuinTables(b: Buffer): Partial<RuinCode>[] {
  const out: Partial<RuinCode>[] = []
  const u = (o: number): number => b.readUInt16LE(o)
  for (let o = 0; o + 32 <= b.length; o += 2) {
    if (u(o) === BAY && RAILS.every((zone, i) => u(o + i * 8) === BAY && u(o + i * 8 + 6) === zone))
      out.push({ pits: RAILS.map((zone, i) => ({ x: u(o + i * 8 + 2), z: u(o + i * 8 + 4), zone })) })
    if (u(o) === 0 && [1, 2, 3, 4].every((i) => u(o + i * 4) > u(o + i * 4 - 4) && u(o + i * 4 + 2) === u(o + 2) + i) && u(o + 2) === 10471)
      out.push({ steps: [0, 1, 2, 3, 4].map((i) => [u(o + i * 4), u(o + i * 4 + 2)]) })
    const [ax, az, aw, ah, bx, bz, bw, bh] = [0, 2, 4, 6, 8, 10, 12, 14].map((k) => u(o + k))
    if (aw === 1 && ah === 2 && bw === 1 && bh === 2 && az === bz && bx > ax && ax && az && bx < 64 && az < 64)
      out.push({ slabs: [{ x: ax, z: az, w: aw, h: ah }, { x: bx, z: bz, w: bw, h: bh }] })
  }
  return out
}

const cache = new WeakMap<NdsRom, RuinCode>()
export function readRuinCode(rom: NdsRom): RuinCode {
  let got = cache.get(rom)
  if (got) return got
  const all = readGen5Modules(rom).overlays.flatMap(({ data }) => findRuinTables(data))
  const one = <K extends keyof RuinCode>(k: K): RuinCode[K] => {
    const found = all.filter((t) => t[k])
    if (found.length !== 1) throw new Error(`ruines, table « ${k} » : ${found.length} au lieu d'une`)
    return found[0][k] as RuinCode[K]
  }
  cache.set(rom, (got = { pits: one('pits'), steps: one('steps'), slabs: one('slabs') }))
  return got
}

/** Changement de carte écrit dans un script. */
const goTo = (zone: number, to: Landing, x: number, y: number, dir: number): IrInstr[] => [
  ['u_leave', zone, to.ox, to.oy], ['dsprewarp'], ['warpstay', to.group, to.index, 255, x, y], ['dsarrive', dir], ['u_arrived']
]

/** Les trois scripts de la commande 200, pour la zone qui les lance. */
function diveScripts(rom: NdsRom, zone: number): Record<string, IrInstr[]> {
  const { pits } = readRuinCode(rom)
  const out: Record<string, IrInstr[]> = {}
  const corner = unysCorner(rom, BAY)!
  if (zone === BAY) {
    // descendre : la fosse sous le joueur dit la galerie ; sa case est gardée pour remonter au même endroit
    const at = SCRIPTS + 0x100
    out[String(SCRIPTS)] = [['u_actorpos', 255, UNYS_DIVE_X, UNYS_DIVE_Y], ['goto', ROM_BASE + at]]
    pits.forEach((p, i) => {
      const miss = ROM_BASE + (i + 1 < pits.length ? at + i + 1 : at + 0x80)
      const fly = readGen5Zones(rom)[p.zone].fly
      const to = unysRailLanding(rom, p.zone, fly.x, fly.y, fly.z)
      out[String(at + i)] = !to ? [['goto', miss]] : [
        ['compare_var_to_value', UNYS_DIVE_X, p.x], ['goto_if', 0, miss], ['compare_var_to_value', UNYS_DIVE_X, p.x + PIT - 1], ['goto_if', 2, miss],
        ['compare_var_to_value', UNYS_DIVE_Y, p.z], ['goto_if', 0, miss], ['compare_var_to_value', UNYS_DIVE_Y, p.z + PIT - 1], ['goto_if', 2, miss],
        ['setvar', UNYS_RUIN_STEPS, 0], ...goTo(p.zone, to, to.x, to.y, 0), ['return']
      ]
    })
    out[String(at + 0x80)] = [['return']]
    return out
  }
  // remonter : depuis une galerie, au milieu de sa fosse ; emporté depuis les salles, sur la case d'où l'on a plongé
  const own = pits.find((p) => p.zone === zone)
  const mid = unysLanding(rom, BAY, (own ?? pits[0]).x + 1, (own ?? pits[0]).z + 1)!
  out[String(SCRIPTS + 1)] = [...goTo(BAY, mid, mid.x, mid.y, 1), ['return']]
  out[String(SCRIPTS + 2)] = [
    ['subvar', UNYS_DIVE_X, corner.x], ['subvar', UNYS_DIVE_Y, corner.z],
    ['compare_var_to_value', UNYS_DIVE_X, corner.width], ['goto_if', 4, ROM_BASE + SCRIPTS + 1],
    ...goTo(BAY, mid, UNYS_DIVE_X, UNYS_DIVE_Y, 1), ['return']
  ]
  return out
}

/** Les scripts de la commande 200, s'ils sont appelés par ces scripts-là. */
export function unysRuinScripts(rom: NdsRom, zone: number, scripts: Record<string, IrInstr[]>): Record<string, IrInstr[]> {
  const called = Object.values(scripts).some((list) => list.some((i) => i[0] === 'call' && Number(i[1]) >= ROM_BASE + SCRIPTS && Number(i[1]) <= ROM_BASE + SCRIPTS + 2))
  return called && unysRuinIds(zone).length ? diveScripts(rom, zone) : {} // les seules zones où le jeu les joint
}

/** Cases ajoutées à un barrage large, et les ordres de ses mouvements recopiés pour elles. */
export function widenBlocks(events: Pick<Gen5Events, 'npcs'>, objects: ObjectEvent[], scripts: Record<string, IrInstr[]>): { objects: ObjectEvent[]; scripts: Record<string, IrInstr[]> } {
  const parts: { of: number; id: number; dx: number; dy: number }[] = []
  const out = objects.map((o) => (events.npcs.find((n) => n.id === o.localId)?.script === MUTE ? { ...o, mute: true } : o))
  for (const n of events.npcs.filter((q) => q.model === BLOCK_MODEL)) {
    const base = out.find((o) => o.localId === n.id)
    if (!base) continue
    for (let dy = 0; dy < Math.max(1, n.params[1]); dy++)
      for (let dx = 0; dx < Math.max(1, n.params[0]); dx++) {
        if (!dx && !dy) continue
        const id = PARTS + parts.length
        parts.push({ of: n.id, id, dx, dy: -dy })
        out.push({ ...base, localId: id, x: base.x + dx, y: base.y - dy })
      }
  }
  if (!parts.length) return { objects: out, scripts }
  const copy = (i: IrInstr): IrInstr[] => {
    if (i[0] !== 'u_move' && i[0] !== 'u_put') return [i]
    const mine = parts.filter((p) => p.of === i[1])
    return [i, ...mine.map((p): IrInstr => (i[0] === 'u_move' ? ['u_move', p.id, ...i.slice(2)] : ['u_put', p.id, Number(i[2]) + p.dx, Number(i[3]) + p.dy, ...i.slice(4)]) as IrInstr)]
  }
  return { objects: out, scripts: Object.fromEntries(Object.entries(scripts).map(([k, list]) => [k, list.flatMap(copy)])) }
}

export interface UnysRuinZone {
  triggers: Gen5Trigger[] // ceux qui partent en marchant
  bgs: BgEvent[] // lus avec A : inscriptions des salles
  scripts: Record<string, IrInstr[]>
  ruins?: UnysRuins
}

/** Ce que les Ruines ajoutent à une zone ; null ailleurs. `entry` : adresse d'un script traduit. */
export function unysRuins(rom: NdsRom, zone: number, events: Gen5Events, frame: UnysFrame, entry: (id: number) => number): UnysRuinZone | null {
  if (zone !== BAY && !INSIDE.includes(zone) && !RAILS.includes(zone)) return null
  const code = readRuinCode(rom)
  const [ox, oz] = [frame.x0 * frame.side, frame.z0 * frame.side]
  const scripts = diveScripts(rom, zone)
  const bgs: BgEvent[] = []
  const dive = zone === BAY ? { pits: code.pits.map((p) => ({ x: p.x - ox, y: p.z - oz, w: PIT, h: PIT })), script: entry(DIVE[0]), team: entry(DIVE[1]) } : undefined
  if (!INSIDE.includes(zone)) return { triggers: events.triggers, bgs, scripts, ...(dive ? { ruins: { dive } } : {}) }
  events.triggers.forEach((t, n) => {
    const script = entry(t.script)
    if (t.type !== PRESS || t.pos.rail || !script) return
    // le panneau n'a pas de condition : un script à nous la regarde avant
    const key = SCRIPTS + 0x1000 + n
    scripts[String(key)] = [['compare_var_to_value', unysVar(t.variable), t.value], ['goto_if', 5, ROM_BASE + SCRIPTS + 0xfff], ['goto', script]]
    for (let dz = 0; dz < t.pos.height; dz++)
      for (let dx = 0; dx < t.pos.width; dx++) bgs.push({ x: t.pos.x + dx - ox, y: t.pos.z + dz - oz, kind: 0, script: ROM_BASE + key })
  })
  scripts[String(SCRIPTS + 0xfff)] = [['end']]
  const slab = (i: number, ids: number[], flag: number): UnysRuinMove => ({ x: code.slabs[i].x - ox, y: code.slabs[i].z - oz, w: code.slabs[i].w, h: code.slabs[i].h, flag: unysFlag(flag), scripts: ids.map(entry) })
  const moves = zone === 246 ? { flash: slab(0, FLASH, FLASH_FLAG) } : zone === 247 ? { strength: slab(1, STRENGTH, STRENGTH_FLAG) } : undefined
  return {
    triggers: events.triggers.filter((t) => t.type !== PRESS),
    bgs,
    scripts,
    ruins: { steps: code.steps.map(([at, id]) => [at, entry(id)]), ...(moves ? { moves } : {}) }
  }
}
