// Specials de Rouge Feu / Vert Feuille joués par l'hôte : Îles Écume, téléporteur de Léo, lumières, diplôme,
// secousse d'écran, fossiles du musée.
import { capWait } from '@shared/scriptGuards'
import { KANTO_SLOT_ID } from '@shared/kantoSlot'
import {
  cableSteps, FORCE_SURF, housingSteps, KANTO_HOST_SPECIALS, LEAGUE_LIGHT, SEAFOAM_DUMP, SHOW_DIPLOMA,
  TELEPORT_CABLE, TELEPORT_HOUSING, type DiplomaPage, type TileStep
} from '@shared/kantoSpecials'
import type { SpecialCtx } from '@shared/scriptVm'
import { FOSSIL_CLOSE, FOSSIL_OPEN, fossilPlace, SHAKE_SCREEN, type FossilPic } from '@shared/kantoServices'
import { shakeParams } from '@shared/hoennScenes'
import type MapScene from './MapScene'
import { ANIMATE_ELEVATOR, CLOSE_FLOOR_WINDOW, ELEVATOR_CURSOR, elevatorTrip, FLOOR_WINDOW, GET_ELEVATOR_FLOOR, SS_ANNE_LEAVES } from '@shared/kantoScenes'
import type { ScriptIR } from '@shared/scriptIr'
import { playAnne } from './kantoAnneScene'
import type { FloorWindow } from './KantoFloorWindow'

export interface KantoDeps {
  silent: boolean
  scene: () => MapScene | null
  setMetatile: (x: number, y: number, id: number) => void // bloc solide posé sur la carte
  startLight: (flags: Set<number> | undefined) => void
  diploma: (page: DiplomaPage) => Promise<void>
  fanfare: (song: number) => void
  fossil: (pic: FossilPic | null) => void // null = image fermée
  script: () => ScriptIR | null | undefined // scripts et données de la carte (ascenseur, paquebot)
  dynamic: () => { group: number; map: number } | null // carte d'où l'on est entré dans l'ascenseur
  floorWindow: (win: FloorWindow | null) => void
  listStart: (n: number) => void // menu des étages : entrée où l'ouvrir
  se: (n: number) => void
}

export const isKantoHostSpecial = (id: number): boolean => KANTO_HOST_SPECIALS.includes(id)

// Animation de blocs autour du joueur : sans attente (comme la tâche du jeu), abandonnée si la carte change.
function animate(d: KantoDeps, steps: TileStep[]): void {
  const sc = d.scene()
  const pos = sc?.getTile()
  if (!sc || !pos) return
  for (const s of steps)
    window.setTimeout(() => {
      if (d.scene() === sc) for (const t of s.tiles) d.setMetatile(pos.x + t.dx, pos.y + t.dy, t.id)
    }, (s.frame * 1000) / 60)
}

export async function kantoHostSpecial(id: number, ctx: SpecialCtx | undefined, d: KantoDeps): Promise<number> {
  if (id === LEAGUE_LIGHT) d.startLight(ctx?.flags) // aussi en silence : le script de la carte la lance à l'arrivée
  const lift = d.script()?.elevator
  const from = d.dynamic()
  const key = from ? `${from.group}.${from.map}` : ''
  if (id === GET_ELEVATOR_FLOOR) {
    if (lift && ctx) ctx.vars[lift.floorVar] = lift.floors[key] ?? lift.floor
    return 0
  }
  if (id === ELEVATOR_CURSOR) {
    const row = lift?.cursors[key] ?? 0
    if (!d.silent) d.listStart(row)
    return row
  }
  // GetRandomSlotMachineId : chance de la machine où l'on s'assied, lue ensuite par playslotmachine
  if (id === KANTO_SLOT_ID) return window.api.slotLuck(0)
  if (d.silent) return 0
  if (lift && id === FLOOR_WINDOW) d.floorWindow({ title: lift.title, floor: lift.names[ctx?.vars[0x8005] ?? 0] ?? '', ...lift.window })
  if (id === CLOSE_FLOOR_WINDOW) d.floorWindow(null)
  if (lift && id === ANIMATE_ELEVATOR) {
    const trip = elevatorTrip(lift, ctx?.vars[0x8005] ?? 0, ctx?.vars[0x8006] ?? 0)
    const sc = d.scene()
    d.se(lift.se)
    for (const v of trip.views)
      window.setTimeout(() => {
        if (d.scene() === sc) for (const t of v.tiles) d.setMetatile(t.x, t.y, t.id)
      }, v.ms)
    await capWait(sc?.shakeScreen(trip.ms, 0.006), 8000, 'elevator')
    d.se(lift.seEnd)
  }
  const anne = d.script()?.anne
  const sc = d.scene()
  if (id === SS_ANNE_LEAVES && anne && sc) await capWait(playAnne(sc, anne, d.se), 60000, 'anne')
  if (id === FORCE_SURF) d.scene()?.forceSurf()
  if (id === SEAFOAM_DUMP) await capWait(d.scene()?.dismountNorth(), 5000, 'seafoam')
  if (id === TELEPORT_HOUSING) animate(d, housingSteps(ctx?.vars[0x8004] ?? 0))
  if (id === TELEPORT_CABLE) animate(d, cableSteps())
  if (id === FOSSIL_OPEN) {
    const r = await window.api.daycareSpecial(FOSSIL_OPEN, ctx?.vars[0x8004] ?? 0, 0)
    const png = r?.str?.[0]
    if (png) d.fossil({ png, ...fossilPlace(ctx?.vars[0x8005] ?? 10, ctx?.vars[0x8006] ?? 3) })
  }
  if (id === FOSSIL_CLOSE) d.fossil(null)
  if (id === SHAKE_SCREEN) {
    const p = shakeParams(ctx?.vars[0x8004] ?? 0, ctx?.vars[0x8005] ?? 0, ctx?.vars[0x8006] ?? 8, ctx?.vars[0x8007] ?? 3)
    await capWait(d.scene()?.shakeScreen(p.ms, p.intensity), 5000, 'shake')
  }
  if (id === SHOW_DIPLOMA) {
    const r = await window.api.daycareSpecial(SHOW_DIPLOMA, 0, 0)
    const page = r?.str?.[0]
    if (page) {
      const data = JSON.parse(page) as DiplomaPage
      if (data.fanfare) d.fanfare(data.fanfare)
      await capWait(d.diploma(data), 65000, 'diploma')
    }
  }
  return 0
}
