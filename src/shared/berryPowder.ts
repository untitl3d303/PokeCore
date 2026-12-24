// Poudre Baies (les deux jeux) : quantité dans la sauvegarde, specials du marchand et du Croque-Baies (numéros Rouge Feu).
import { EM_SPECIAL_ONLY } from './specialMap'
import type { IrInstr, ScriptIR } from './scriptIr'
import { ROM_BASE } from './scriptIr'

const em = (n: number): number => EM_SPECIAL_ONLY + n

export const MAX_POWDER = 99999
export const POWDER_JAR = 372 // objet « Pot Poudre » (vérifié sur les ROM : romBerryCrush.test.ts)

export const HAS_BERRY = 411 // HasAtLeastOneBerry
export const POWDER_SHOW = 412 // DisplayBerryPowderVendorMenu
export const POWDER_HIDE = 413 // RemoveBerryPowderVendorMenu
export const EM_HAS_POWDER = em(465) // HasEnoughBerryPowder (Rouge Feu : 414)
export const FR_HAS_POWDER = 414
export const EM_TAKE_POWDER = em(466) // TakeBerryPowder (Rouge Feu : 415)
export const FR_TAKE_POWDER = 415
export const POWDER_PRINT = 416 // PrintPlayerBerryPowderAmount
export const CRUSH_RANKING = 418 // ShowBerryCrushRankings
export const WIRELESS = 362 // IsWirelessAdapterConnected
export const LEAD_GROUP = 363 // TryBecomeLinkLeader
export const JOIN_GROUP = 364 // TryJoinLinkGroup
export const GROUP_BERRY_CRUSH = 5 // VAR_0x8004
export const LINKUP_END = 6 // ni réussite ni échec : le script du guichet se termine

export const POWDER_SPECIALS = [HAS_BERRY, POWDER_SHOW, POWDER_HIDE, FR_HAS_POWDER, FR_TAKE_POWDER, EM_HAS_POWDER, EM_TAKE_POWDER, POWDER_PRINT, CRUSH_RANKING]

export const addPowder = (have: number, more: number): number => Math.min(MAX_POWDER, Math.max(0, have) + Math.max(0, Math.floor(more)))
// null = pas assez : rien n'est retiré
export const takePowder = (have: number, cost: number): number | null => (cost >= 0 && have >= cost ? have - cost : null)

// Le script, à partir d'ici, peut-il atteindre ce special ? (le guichet du Coin Direct, pas la Salle de Réunion)
export function reachesSpecial(ir: ScriptIR, script: string, index: number, id: number): boolean {
  const seen = new Set<string>()
  const todo: [string, number][] = [[script, index]]
  while (todo.length) {
    const [key, from] = todo.pop()!
    const code: IrInstr[] = ir.scripts[key] ?? []
    for (let i = from; i < code.length; i++) {
      const [op, ...a] = code[i]
      if ((op === 'special' && a[0] === id) || (op === 'specialvar' && a[1] === id)) return true
      if (op.startsWith('goto') || op.startsWith('call')) {
        const next = String((a[a.length - 1] ?? 0) - ROM_BASE)
        if (ir.scripts[next] && !seen.has(next)) {
          seen.add(next)
          todo.push([next, 0])
        }
      }
      if (op === 'goto' || op === 'end' || op === 'return') break
    }
  }
  return false
}
