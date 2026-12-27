// Cocons de la 3e arène : pousser contre l'un d'eux emmène à un autre étage, ou chez le Champion. Dans le jeu, le code
// lance les scripts 1 à 5 de la zone autour du trajet ; ici un script fait de même, le trajet étant un fondu au noir.
import type { CoordEvent } from '../../../shared/mapEvents'
import type { Dir } from '../../../shared/movement'
import { ROM_BASE, type IrInstr } from '../../../shared/scriptIr'
import { unysFlag, unysVar } from '../../../shared/unysFlags'
import type { NdsRom } from '../ndsRom'
import { realZone } from './gen5Version'
import { COCOON_GYM, COCOON_HEART, readCocoons, unysFloor, zoneAtFloor } from './unysFloors'
import { unysLanding } from './unysLanding'
import type { UnysScripts } from './unysScripts'

const RIDES = 25000 * 0x10000 // adresses à nous, après celles d'unysScripts
const [CLIMB_IN, CLIMB_OUT, BACK] = [1, 2, 4] // premiers scripts du départ, de l'arrivée, du retour de la salle
const SHORTCUT = 8 // ce trajet n'existe qu'une fois revenu par l'autre bout
const SHORTCUT_FLAG = 0x109
const [INDEX, PARAM] = [0x8000, 0x8001] // ce que le code donne aux scripts
const FLAG_VAR = 0xf001
const STEP: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
const DIRS = Object.keys(STEP) as Dir[]
const JUMP: Record<Dir, number> = { down: 0x42, up: 0x43, left: 0x44, right: 0x45 }
const HIDE = 0x60
const PLAYER = 255
const BLACK = 1
const NEW_FRAME = 255

export interface UnysCocoons {
  coords: CoordEvent[]
  scripts: Record<string, IrInstr[]>
}

/** `gym` : les scripts de la zone 29, d'où viennent ceux du trajet. */
export function unysCocoons(rom: NdsRom, zone: number, gym: UnysScripts): UnysCocoons {
  const out: UnysCocoons = { coords: [], scripts: {} }
  const heart = realZone(zone) === COCOON_HEART
  const floor = unysFloor(zone) ?? 0
  readCocoons(rom).rides.forEach((r, i) => {
    if (r.heart !== heart || (!heart && r.from.floor !== floor)) return
    const far = heart ? 1 : 2 // cases entre le joueur et le cocon
    for (const dir of r.dir ? [r.dir] : DIRS) {
      const key = RIDES + i * 8 + DIRS.indexOf(dir)
      const code: IrInstr[] = [['u_begin', realZone(zone), 0, 0]]
      if (i === SHORTCUT) {
        code.push(['u_flag', unysFlag(SHORTCUT_FLAG), FLAG_VAR], ['compare_var_to_value', FLAG_VAR, 0], ['goto_if', 1, ROM_BASE + key + 0x8000])
        out.scripts[String(key + 0x8000)] = [['u_finish'], ['end']]
      }
      code.push(['lockall'])
      if (heart) code.push(['u_move', PLAYER, JUMP[dir], HIDE], ['u_moved'])
      else code.push(['call', gym.called(CLIMB_IN)])
      code.push(['u_ride', 1, r.script ? 1 : 0, i], ['u_fade', BLACK]) // le jeu ne fond au noir que pour les trajets à script
      const give: IrInstr[] = [['setvar', unysVar(INDEX), i], ['setvar', unysVar(PARAM), r.param]]
      if (r.to) {
        const at = unysLanding(rom, COCOON_GYM, r.to.x, r.to.z)
        const to = zoneAtFloor(COCOON_GYM, r.to.floor)
        if (!at) return
        code.push(['u_leave', COCOON_GYM, at.ox, at.oy], ['dsprewarp'], ['warpstay', to >> 8, to & 255, NEW_FRAME, at.x, at.y], ['dsarrive', 1], ['u_arrived'], ...give, ['u_fade', 0])
      } else code.push(...give)
      code.push(['u_ridedone'], ['call', gym.called((heart ? BACK : CLIMB_OUT) + r.script)], ['releaseall'], ['u_finish'], ['end'])
      out.scripts[String(key)] = code
      out.coords.push({ x: r.from.x - STEP[dir][0] * far, y: r.from.z - STEP[dir][1] * far, trigger: 0, value: 0, script: ROM_BASE + key, push: dir })
    }
  })
  return heart ? { ...out, scripts: { ...gym.ir.scripts, ...out.scripts } } : out // la salle du Champion emprunte ceux de l'arène
}
