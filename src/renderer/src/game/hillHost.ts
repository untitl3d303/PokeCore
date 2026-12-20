// Butte d'entraînement côté écran : specials (accueil, sommet, tableau des records), plan de l'étage posé bloc par bloc, combat des dresseurs
// de l'étage avec la vraie équipe du joueur, retour à l'accueil si le défi est perdu. Le reste (état, équipes, prix) : src/main/trainerHill.ts.
import { EM_HILL_RECORDS, EM_TRAINER_HILL, HILL_MAX_TIME, HILL_PER_FLOOR, HILL_SPECIALS, hillClockText, hillTrainerId } from '@shared/trainerHill'

const VAR_RESULT = 0x800d
type Here = { group: number; index: number } | null
interface Ctx { vars: Record<number, number>; buffers: string[]; flags?: Set<number> }

export interface HillDeps {
  silent: boolean
  here: () => Here
  say: (text: string) => Promise<void> // message du jeu
  fight: (a: number, b: number | undefined, defeat: string | undefined) => Promise<boolean> // combat (vrai = gagné)
  warpTo: (group: number, index: number, x: number, y: number) => Promise<void>
  hasTwo: () => Promise<boolean> // au moins 2 monstres en forme
  modeNames: () => string[] // noms des 4 défis (menu de l'accueil, textes de la ROM)
}

const call = <T>(op: string, ...a: unknown[]): Promise<T> => window.api.hillCall(op, ...a) as Promise<T>
export const isHillSpecial = (id: number): boolean => HILL_SPECIALS.includes(id)

export async function hillHostSpecial(id: number, ctx: Ctx | undefined, talked: number | undefined, d: HillDeps): Promise<number> {
  const vars = ctx?.vars ?? {}
  if (id === EM_HILL_RECORDS) {
    if (d.silent) return 0
    const best = await call<number[]>('records')
    const names = d.modeNames()
    await d.say(best.map((f, i) => `${names[i] ?? `#${i + 1}`} : ${f >= HILL_MAX_TIME ? '--:--.--' : hillClockText(f)}`).join('\n'))
    return 0
  }
  if (id !== EM_TRAINER_HILL) return 0
  const r = await call<{ result: number; vars?: Record<number, number>; str?: Record<number, string> } | null>('special', [vars[0x8004] ?? 0, vars[0x8005] ?? 0, 0], d.here(), talked ?? vars[0x800f] ?? 0)
  if (ctx && r?.str) for (const [k, v] of Object.entries(r.str)) ctx.buffers[Number(k)] = v
  if (r && (vars[0x8004] ?? 0) === 11 && !d.silent && r.str?.[3]) await d.say(r.str[3]) // ShowTrainerHillPostBattleText
  if (ctx) ctx.vars[VAR_RESULT] = r?.result ?? 0
  return r?.result ?? 0
}

// Plan de l'étage : les 16 x 16 cases sous les 5 rangées fixes. Rend vrai si la carte est un étage du défi en cours.
export async function hillApplyFloor(here: Here, put: (x: number, y: number, id: number, imp: boolean) => void): Promise<boolean> {
  if (!here) return false
  const cells = await call<{ x: number; y: number; id: number; imp: boolean }[] | null>('floor', here)
  if (!cells) return false
  for (const c of cells) put(c.x, c.y, c.id, c.imp)
  return true
}

export async function hillTimeNow(): Promise<{ frames: number; running: boolean; active: boolean }> {
  return call('time')
}

// Un dresseur de l'étage peut-il repérer le joueur ? (pas déjà battu) / s'associer au premier ?
export async function hillCanSpot(here: Here, localId: number): Promise<boolean> {
  return !(await call<boolean>('beaten', here, localId))
}
export async function hillCanPair(here: Here, a: number, b: number, d: HillDeps): Promise<boolean> {
  return (await d.hasTwo()) && !(await call<boolean>('beaten', here, b)) && a !== b
}

// Combat d'un dresseur (ou de deux qui voient le joueur ensemble) : intro, combat, issue. Faux = défi perdu : retour à l'accueil.
export async function hillBattleFlow(d: HillDeps, talked: number | undefined, paired: boolean): Promise<boolean> {
  const here = d.here()
  const a = talked ?? 1
  const b = paired ? (a === 1 ? 2 : 1) : undefined
  const ta = await call<{ floor: number; before: string; lose: string } | null>('talk', here, a)
  if (!ta) return true
  if (ta.before) await d.say(ta.before)
  const tb = b ? await call<{ before: string } | null>('talk', here, b) : null
  if (tb?.before) await d.say(tb.before)
  const won = await d.fight(hillTrainerId(ta.floor, a - 1), b ? hillTrainerId(ta.floor, b - 1) : undefined, ta.lose || undefined)
  const entrance = await call<[number, number] | null>('end', here, b ? [a, b] : [a], won)
  if (!won && entrance) {
    await d.warpTo(entrance[0], entrance[1], 9, 6) // TrainerHill_EventScript_WarpToEntranceCounter : le comptoir de l'accueil
    return false
  }
  return true
}
void HILL_PER_FLOOR
