// Tour des Dresseurs côté écran : special CallTrainerTowerFunc (combats avec la vraie équipe, musique de rencontre, textes), records
// de l'accueil, mise en page des étages Double et K.O. Le reste (état, équipes, lot, chronomètre) : src/main/trainerTower.ts.
import type { LayoutCell } from '@shared/maps'
import type { ScriptIR } from '@shared/scriptIr'
import { CALL_TRAINER_TOWER, MB_TOWER_MONITOR, NOT_IN_TOWER_LOBBY, SHOW_BATTLE_RECORDS, TF, TOWER_SPECIALS } from '@shared/trainerTower'

const VAR_RESULT = 0x800d
const VAR_TEMP_1 = 0x4001
const WON = 1
const LOST = 2
type Here = { group: number; index: number } | null
interface Ctx { vars: Record<number, number>; buffers: string[] }

export interface TowerDeps {
  silent: boolean
  here: () => Here
  ir: () => ScriptIR | undefined
  say: (text: string) => Promise<void>
  fight: (id: number, defeat: string | undefined) => Promise<boolean> // vrai = gagné ; défaite : le script ramène à l'accueil
  song: (id: number) => void
}

const call = <T>(op: string, ...a: unknown[]): Promise<T> => window.api.towerCall(op, ...a) as Promise<T>
export const isTowerSpecial = (id: number): boolean => TOWER_SPECIALS.includes(id) || id === SHOW_BATTLE_RECORDS

// Noms des défis : le menu de la ROM (4 défis et « sortir ») présent dans les scripts de l'accueil.
function typeNames(ir: ScriptIR | undefined): string[] {
  for (const code of Object.values(ir?.scripts ?? {}))
    for (const i of code) if (i[0] === 'multichoice' && ir?.multi?.[String(i[3])]?.length === 5) return ir.multi[String(i[3])].slice(0, 4)
  return []
}

// Infirmière : vrai hors de l'accueil de la Tour (reconnu à son menu des défis).
const inLobby = (ir: ScriptIR | undefined): boolean =>
  Object.values(ir?.scripts ?? {}).some((c) => c.some((i) => i[0] === 'special' && i[1] === CALL_TRAINER_TOWER)) && typeNames(ir).length === 4

export async function towerHostSpecial(id: number, ctx: Ctx | undefined, d: TowerDeps): Promise<number> {
  const vars = ctx?.vars ?? {}
  if (id === NOT_IN_TOWER_LOBBY) return inLobby(d.ir()) ? 0 : 1
  if (id === SHOW_BATTLE_RECORDS) {
    if (d.silent || vars[0x8004] !== 1) return 0 // records de combats entre joueurs : pas gardés
    const times = await call<string[]>('records')
    const names = typeNames(d.ir())
    await d.say(times.map((t, i) => `${names[i] ?? `#${i + 1}`} : ${t}`).join('\n'))
    return 0
  }
  if (id !== CALL_TRAINER_TOWER) return 0
  const func = vars[0x8004] ?? 0
  if (func === TF.BATTLE) {
    let outcome = WON // en silence (préparation de carte) : jamais de combat
    if (!d.silent) {
      const b = await call<{ id: number; defeat: string } | null>('battle', d.here(), vars[VAR_TEMP_1] ?? 0)
      outcome = b && (await d.fight(b.id, b.defeat || undefined)) ? WON : LOST
    }
    if (ctx) ctx.vars[VAR_RESULT] = outcome
    return outcome
  }
  const trainer = func === TF.MUSIC ? (vars[VAR_TEMP_1] ?? 0) : (vars[0x8006] ?? 0)
  const r = await call<{ result: number; vars?: Record<number, number>; str?: Record<number, string> }>('special', func, vars[0x8005] ?? 0, trainer, d.here())
  if (ctx) {
    for (const [k, v] of Object.entries(r.str ?? {})) ctx.buffers[Number(k)] = v
    for (const [k, v] of Object.entries(r.vars ?? {})) ctx.vars[Number(k)] = v
    ctx.vars[VAR_RESULT] = r.result
  }
  if (func === TF.MUSIC && !d.silent) d.song(r.result)
  return r.result
}

// A devant un écran de la Tour (pas un script de carte : le jeu le reconnaît à la case). Faux = autre chose.
export async function towerSign(beh: number | undefined, say: (text: string) => Promise<void>): Promise<boolean> {
  if (((beh ?? 0) & 0x1ff) !== MB_TOWER_MONITOR) return false
  const text = await call<string>('panel')
  if (text) await say(text)
  return !!text
}

// Arrivée sur une carte : défi quitté = abandonné ; étage d'un défi Double ou K.O. = cases de l'autre mise en page.
export async function towerApplyFloor(here: Here, put: (c: LayoutCell) => void): Promise<void> {
  for (const c of (await call<LayoutCell[] | null>('enter', here)) ?? []) put(c)
}
