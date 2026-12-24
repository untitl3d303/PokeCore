// Tickets de Roc Nombril et de l'Île Aurore : cadeau de Célio (Centre de l'Île 1) après la quête du Rubis et du Saphir
// (choix du joueur). Fin de quête lue dans son script : VAR 0x4076 passe à 6 quand il reçoit le Saphir (7 ensuite).
// Émeraude : voir plus bas. Le cadeau est un petit script ajouté devant le sien : objet, message et fanfare sont ceux de la ROM (callstd 0).
import type { IrInstr, ScriptIR } from './scriptIr'
import { EM_EVENT_DESTINATIONS } from './emIslands'

export const VAR_CELIO_QUEST = 0x4076
export const CELIO_QUEST_DONE = 6
const CELIO_LAST_SCENE = 7
export const EVENT_TICKETS = [
  { item: 370, received: 0x2a8, ship: 0x84a }, // Ticket Mystère -> Roc Nombril
  { item: 371, received: 0x2a7, ship: 0x84b } // Ticket Aurore -> Île Aurore
]
const VAR_RESULT = 0x800d
const GIFT_KEY = 'gift:tickets'

export const isCelioScript = (code: IrInstr[] | undefined): boolean =>
  !!code && code.some(([op, v, n]) => op === 'compare_var_to_value' && v === VAR_CELIO_QUEST && n === CELIO_LAST_SCENE)

// Script du cadeau, ou null (pas Célio, quête non finie, déjà donnés). `have` : objet déjà dans le Sac ;
// sac plein : la ROM le dit, aucun drapeau n'est posé, le cadeau revient la fois suivante.
// Émeraude : Norman (arène de Clémenti), après la Ligue et une fois le billet du ferry reçu (choix du joueur).
// Son script est reconnu à l'aiguillage sur la variable de son arène (0x4085, cas 8 = revanche).
const VAR_NORMAN_STATE = 0x4085
export const FLAG_EM_GAME_CLEAR = 0x864
export const FLAG_EM_SS_TICKET = 0x123
export const EM_TICKETS = EM_EVENT_DESTINATIONS.map((d) => ({ item: d.item, received: d.received ?? d.ship, ship: d.ship }))
export const isNormanScript = (code: IrInstr[] | undefined): boolean =>
  !!code && code.some(([op, , v]) => op === 'copyvar' && v === VAR_NORMAN_STATE) && code.some(([op, , n]) => op === 'compare_var_to_value' && n === 8)

export async function ticketGift(
  ir: ScriptIR, entry: string, flags: Set<number>, vars: Record<number, number>,
  have: (item: number) => Promise<boolean>, space: (item: number) => Promise<boolean>, emerald = false
): Promise<{ key: string; scripts: ScriptIR['scripts'] } | null> {
  const ready = emerald
    ? isNormanScript(ir.scripts[entry]) && flags.has(FLAG_EM_GAME_CLEAR) && flags.has(FLAG_EM_SS_TICKET)
    : isCelioScript(ir.scripts[entry]) && (vars[VAR_CELIO_QUEST] ?? 0) >= CELIO_QUEST_DONE
  if (!ready) return null
  const todo = (emerald ? EM_TICKETS : EVENT_TICKETS).filter((t) => !flags.has(t.received))
  if (todo.length === 0) return null
  const code: IrInstr[] = [['lock'], ['faceplayer']]
  const marks = (t: (typeof EVENT_TICKETS)[number]): IrInstr[] => [['setflag', t.received], ['setflag', t.ship]]
  for (const t of todo) {
    if (await have(t.item)) {
      code.push(...marks(t)) // déjà dans le Sac : seulement les drapeaux du voyage
      continue
    }
    const room = await space(t.item)
    code.push(['setorcopyvar', 0x8000, t.item], ['setorcopyvar', 0x8001, 1], ['callstd', 0])
    if (room) code.push(...marks(t))
  }
  code.push(['setorcopyvar', VAR_RESULT, 0])
  return { key: GIFT_KEY, scripts: { ...ir.scripts, [GIFT_KEY]: code } }
}
