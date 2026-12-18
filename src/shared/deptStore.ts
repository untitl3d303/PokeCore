// Grand magasin de Nénucrique (Émeraude) : ascenseur. Le script (ROM) pose le menu des étages (multichoicedefault) et les
// destinations ; ces specials donnent l'étage actuel (VAR_DEPT_STORE_FLOOR) et le curseur de départ, lus depuis la
// destination « dynamique » retenue en entrant dans l'ascenseur (la carte d'où l'on vient).
import { specialFromEmerald } from './specialMap'

export const EM_SET_DEPT_FLOOR = specialFromEmerald(219) // SetDeptStoreFloor : VAR_DEPT_STORE_FLOOR d'après l'étage d'où l'on vient
export const EM_ELEVATOR_SELECT = specialFromEmerald(308) // ShowDeptStoreElevatorFloorSelect : cadre « étage actuel » (décor seul)
export const EM_ELEVATOR_DEFAULT = specialFromEmerald(433) // GetDeptStoreDefaultFloorChoice : cran du curseur (0 = 5e ... 4 = 1er)
export const EM_ELEVATOR_CLOSE = specialFromEmerald(525) // CloseDeptStoreElevatorWindow : ferme le cadre (décor seul)
export const EM_MOVE_ELEVATOR = specialFromEmerald(276) // MoveElevator : secousse du trajet
export const DEPT_STORE_SPECIALS = [EM_SET_DEPT_FLOOR, EM_ELEVATOR_DEFAULT, EM_MOVE_ELEVATOR]
export const DEPT_STORE_NO_EFFECT: Record<number, string> = {
  [EM_ELEVATOR_SELECT]: 'ShowDeptStoreElevatorFloorSelect : cadre « étage actuel » de l\'ascenseur (décor seul)',
  [EM_ELEVATOR_CLOSE]: 'CloseDeptStoreElevatorWindow : ferme ce cadre (décor seul)'
}

export const DEPT_STORE_GROUP = 13
export const VAR_DEPT_STORE_FLOOR = 0x4043
const FIRST_FLOOR_MAP = 16 // carte du rez-de-chaussée (13.16) ; les étages 2-5 suivent, puis le toit (13.21) : vérifié par la sonde B7a
const FLOOR_VALUE_1F = 4 // valeur de VAR_DEPT_STORE_FLOOR au rez-de-chaussée (la ROM compte depuis B4F) : vérifiée par la sonde B7a
const ROOFTOP_VALUE = 15

// Valeur de VAR_DEPT_STORE_FLOOR d'une carte du magasin (rez-de-chaussée par défaut, comme le jeu).
export function floorValueOf(group: number | undefined, map: number | undefined): number {
  if (group !== DEPT_STORE_GROUP || map === undefined || map < FIRST_FLOOR_MAP || map > FIRST_FLOOR_MAP + 5) return FLOOR_VALUE_1F
  return map === FIRST_FLOOR_MAP + 5 ? ROOFTOP_VALUE : FLOOR_VALUE_1F + (map - FIRST_FLOOR_MAP)
}

// Cran du curseur du menu (0 = 5e étage ... 4 = rez-de-chaussée) ; le toit et l'inconnu = 0.
export function defaultFloorChoice(group: number | undefined, map: number | undefined): number {
  const v = floorValueOf(group, map)
  return group === DEPT_STORE_GROUP && map !== undefined && v >= FLOOR_VALUE_1F && v < ROOFTOP_VALUE ? FLOOR_VALUE_1F + 4 - v : 0
}
