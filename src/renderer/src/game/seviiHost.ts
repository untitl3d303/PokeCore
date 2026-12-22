// Îles Sevii (hôte du renderer) : menu du bateau, roche de l'Île Aurore, battements d'ailes de Ho-Oh.
// La logique est dans shared/seviiFerry et shared/eventIslands ; les données viennent de la ROM (main/gbaSevii).
import type { SpecialCtx } from '@shared/scriptVm'
import {
  DEOXYS_INTERACTION, DEOXYS_PALETTE, FLAG_DEOXYS_AWAKENED, ISLAND_HOST_SPECIALS, SE_TRIANGLE_MOVE, SE_TRIANGLE_RESET, SE_WING_FLAP, triangleTouch,
  VAR_DEOXYS_NUM, WING_FLAP_SOUND, wingFlapTimes, type DeoxysData
} from '@shared/eventIslands'
import {
  DRAW_SEAGALLOP_MENU, GET_SEAGALLOP_DESTINATION, GET_SEAGALLOP_NUMBER, IS_LEFT_OF_VERMILION_SAILOR, isLeftOfVermilionSailor, MENU_CANCEL,
  SEVII_FERRY_SPECIALS, seagallopNumber, seagallopPage, seagallopSelected
} from '@shared/seviiFerry'
import { SEVII_API, seviiUnpack } from '@shared/seviiData'

const VAR_RESULT = 0x800d
const VAR_LAST_TALKED = 0x800f // l'objet touché : la roche

export interface SeviiDeps {
  silent: boolean
  menu: (options: string[]) => Promise<number> // choix du joueur, -1 = annulé
  pos: () => { x: number; y: number } | undefined
  map: () => { group: number; index: number } | undefined
  se: (id: number) => void
  rock: (localId: number, x: number, y: number, ms: number, from: number[], to: number[], step: number) => Promise<void>
}

export const isSeviiSpecial = (id: number): boolean => SEVII_FERRY_SPECIALS.includes(id) || ISLAND_HOST_SPECIALS.includes(id)

async function deoxysData(): Promise<DeoxysData | null> {
  const r = await window.api.daycareSpecial(SEVII_API.deoxys, 0, 0)
  return r?.vars ? seviiUnpack(r.vars) : null
}

export async function seviiHostSpecial(id: number, ctx: SpecialCtx | undefined, d: SeviiDeps): Promise<number> {
  const vars = ctx?.vars ?? {}
  const origin = vars[0x8004] ?? 0
  const page = vars[0x8005] ?? 0
  if (id === DRAW_SEAGALLOP_MENU) {
    vars[VAR_RESULT] = MENU_CANCEL
    if (d.silent) return 0
    const t = (await window.api.daycareSpecial(SEVII_API.menu, 0, 0))?.str
    if (!t) return 0
    const i = await d.menu([...seagallopPage(origin, page).map((n) => t[n]), t[8], t[9]])
    vars[VAR_RESULT] = i < 0 ? MENU_CANCEL : i
    return 0
  }
  if (id === GET_SEAGALLOP_DESTINATION) return seagallopSelected(origin, page, vars[VAR_RESULT] ?? MENU_CANCEL)
  if (id === GET_SEAGALLOP_NUMBER) return seagallopNumber(origin, vars[0x8006] ?? 0)
  if (id === IS_LEFT_OF_VERMILION_SAILOR) {
    const p = d.pos()
    const m = d.map()
    return p && m && isLeftOfVermilionSailor(m.group, m.index, p.x) ? 1 : 0
  }
  if (id === WING_FLAP_SOUND) {
    // le script continue pendant que les ailes battent
    if (!d.silent) for (const ms of wingFlapTimes(origin, page)) window.setTimeout(() => d.se(SE_WING_FLAP), ms)
    return 0
  }
  if (id === DEOXYS_INTERACTION || id === DEOXYS_PALETTE) {
    const data = await deoxysData()
    if (id === DEOXYS_PALETTE) {
      const n = vars[VAR_DEOXYS_NUM] ?? 0
      if (data && !d.silent && n > 0) await d.rock(vars[VAR_LAST_TALKED] || 1, data.coords[n][0], data.coords[n][1], 0, data.palettes[0], data.palettes[n], n)
      return 0
    }
    if (!data) {
      vars[VAR_RESULT] = 3 // ROM illisible : rien ne bouge
      return 3
    }
    const turn = triangleTouch(vars, data.caps, ctx?.flags?.has(FLAG_DEOXYS_AWAKENED) ?? false)
    if (turn.result === 2) ctx?.flags?.add(FLAG_DEOXYS_AWAKENED)
    if (turn.move !== null && !d.silent) {
      d.se(turn.move === 0 ? SE_TRIANGLE_RESET : SE_TRIANGLE_MOVE)
      const [x, y] = data.coords[turn.move]
      await d.rock(vars[VAR_LAST_TALKED] || 1, x, y, ((turn.move === 0 ? 60 : 5) * 1000) / 60, data.palettes[0], data.palettes[turn.move], turn.move)
    }
    vars[VAR_RESULT] = turn.result
    return turn.result
  }
  return 0
}
