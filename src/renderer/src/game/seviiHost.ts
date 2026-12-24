// Îles Sevii et îles d'événement d'Émeraude (hôte du renderer) : menu du bateau, roche de l'Île Aurore, ailes de Ho-Oh, Mew.
// La logique est dans shared/seviiFerry et shared/eventIslands ; les données viennent de la ROM (main/gbaSevii).
import type { SpecialCtx } from '@shared/scriptVm'
import {
  DEOXYS_INTERACTION, DEOXYS_PALETTE, FLAG_DEOXYS_AWAKENED, ISLAND_HOST_SPECIALS, SE_TRIANGLE_MOVE, SE_TRIANGLE_RESET, SE_WING_FLAP, triangleTouch,
  VAR_DEOXYS_NUM, VAR_DEOXYS_STEPS, WING_FLAP_SOUND, wingFlapTimes, type DeoxysData
} from '@shared/eventIslands'
import {
  DRAW_SEAGALLOP_MENU, GET_SEAGALLOP_DESTINATION, GET_SEAGALLOP_NUMBER, IS_LEFT_OF_VERMILION_SAILOR, isLeftOfVermilionSailor, MENU_CANCEL,
  SEVII_FERRY_SPECIALS, seagallopNumber, seagallopPage, seagallopSelected
} from '@shared/seviiFerry'
import { SEVII_API, seviiUnpack } from '@shared/seviiData'
import { CAPE_BRINK_DONE, CAPE_BRINK_MOVE, LORELEI_DOLLS, SEVII_SIDE_SPECIALS, ULTIMATE, VAR_RESORT_MON, loreleiDollFlags, ultimateDone } from '@shared/seviiSide'
import {
  EM_DEOXYS_INTERACTION, EM_DEOXYS_KEYS, EM_DEOXYS_PALETTE, EM_FLAG_DEOXYS_SOLVED, EM_ISLAND_HOST_SPECIALS, EM_MEW_ABOVE_GRASS, EM_SE_TRIANGLE_MOVE,
  EM_SE_TRIANGLE_RESET, EM_SE_WING_FLAP, EM_WING_FLAP, MEW_FOUND, VAR_MEW_STEPS
} from '@shared/emIslands'

const VAR_RESULT = 0x800d
const VAR_LAST_TALKED = 0x800f // l'objet touché : la roche

export interface SeviiDeps {
  silent: boolean
  menu: (options: string[]) => Promise<number> // choix du joueur, -1 = annulé
  pos: () => { x: number; y: number } | undefined
  map: () => { group: number; index: number } | undefined
  se: (id: number) => void
  mew?: () => void // Émeraude : Mew trouvé, il sort des herbes
  rock: (localId: number, x: number, y: number, ms: number, from: number[], to: number[], step: number) => Promise<void>
}

export const isSeviiSpecial = (id: number): boolean => SEVII_SIDE_SPECIALS.includes(id) || SEVII_FERRY_SPECIALS.includes(id) || ISLAND_HOST_SPECIALS.includes(id) || EM_ISLAND_HOST_SPECIALS.includes(id)

// Cap Falaise, Résidence Superbe, poupées d'Olga (shared/seviiSide, main/seviiSide).
async function sideSpecial(id: number, ctx: SpecialCtx | undefined): Promise<number> {
  if (!ctx) return 0
  if (id === CAPE_BRINK_DONE) return ultimateDone(ctx.vars[0x8005] ?? 0, ctx.flags ?? new Set()) ? 1 : 0
  const r = await window.api.daycareSpecial(id, ctx.vars[VAR_RESORT_MON] ?? 0, 0)
  if (!r) return 0
  if (id === LORELEI_DOLLS) {
    for (const f of loreleiDollFlags(r.result)) ctx.flags?.delete(f)
    return 0
  }
  Object.assign(ctx.vars, r.vars ?? {})
  for (const [k, v] of Object.entries(r.str ?? {})) ctx.buffers[Number(k)] = v
  const known = ULTIMATE.find((u) => u.tutor === r.vars?.[0x8005])
  return id === CAPE_BRINK_MOVE && known && ctx.flags?.has(known.flag) ? 0 : r.result
}

async function deoxysData(): Promise<DeoxysData | null> {
  const r = await window.api.daycareSpecial(SEVII_API.deoxys, 0, 0)
  return r?.vars ? seviiUnpack(r.vars) : null
}

export async function seviiHostSpecial(id: number, ctx: SpecialCtx | undefined, d: SeviiDeps): Promise<number> {
  const vars = ctx?.vars ?? {}
  const origin = vars[0x8004] ?? 0
  const page = vars[0x8005] ?? 0
  if (SEVII_SIDE_SPECIALS.includes(id)) return sideSpecial(id, ctx)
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
  if (id === EM_MEW_ABOVE_GRASS) {
    if ((vars[0x8004] ?? 0) !== 1) vars[VAR_MEW_STEPS] = MEW_FOUND
    if (!d.silent) d.mew?.()
    return 0
  }
  const em = EM_ISLAND_HOST_SPECIALS.includes(id)
  if (id === WING_FLAP_SOUND || id === EM_WING_FLAP) {
    // le script continue pendant que les ailes battent
    if (!d.silent) for (const ms of wingFlapTimes(origin, page)) window.setTimeout(() => d.se(em ? EM_SE_WING_FLAP : SE_WING_FLAP), ms)
    return 0
  }
  if (id === DEOXYS_INTERACTION || id === DEOXYS_PALETTE || id === EM_DEOXYS_INTERACTION || id === EM_DEOXYS_PALETTE) {
    const keys = em ? EM_DEOXYS_KEYS : { steps: VAR_DEOXYS_STEPS, num: VAR_DEOXYS_NUM }
    const solved = em ? EM_FLAG_DEOXYS_SOLVED : FLAG_DEOXYS_AWAKENED
    const data = await deoxysData()
    if (id === DEOXYS_PALETTE || id === EM_DEOXYS_PALETTE) {
      const n = vars[keys.num] ?? 0
      if (data && !d.silent && n > 0) await d.rock(vars[VAR_LAST_TALKED] || 1, data.coords[n][0], data.coords[n][1], 0, data.palettes[0], data.palettes[n], n)
      return 0
    }
    if (!data) {
      vars[VAR_RESULT] = 3 // ROM illisible : rien ne bouge
      return 3
    }
    const turn = triangleTouch(vars, data.caps, ctx?.flags?.has(solved) ?? false, keys)
    if (turn.result === 2) ctx?.flags?.add(solved)
    if (turn.move !== null && !d.silent) {
      d.se(turn.move === 0 ? (em ? EM_SE_TRIANGLE_RESET : SE_TRIANGLE_RESET) : em ? EM_SE_TRIANGLE_MOVE : SE_TRIANGLE_MOVE)
      const [x, y] = data.coords[turn.move]
      await d.rock(vars[VAR_LAST_TALKED] || 1, x, y, ((turn.move === 0 ? 60 : 5) * 1000) / 60, data.palettes[0], data.palettes[turn.move], turn.move)
    }
    vars[VAR_RESULT] = turn.result
    return turn.result
  }
  return 0
}
