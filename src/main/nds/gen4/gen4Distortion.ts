// Monde Distorsion, version courte : ses étages (plateformes, gravité) ne sont pas refaits. Le script d'arrivée du premier
// étage enchaîne le combat contre le chef de la Galaxie, le légendaire, puis la sortie.
import { ROM_BASE, type IrInstr } from '../../../shared/scriptIr'
import { sinnohVar } from '../../../shared/sinnohFlags'
import type { ZoneHeader } from './gen4Maps'
import { scriptPtr, type Compiler, type Sources } from './gen4ScriptCompile'
import { scriptEntries } from './gen4Scripts'

export const DISTORTION_FIRST = 'D34R0101' // étage d'arrivée
export const DISTORTION_SCRIPT = 3 // son script d'arrivée
const FILE = 2001 // fichier virtuel
// Variables de la ROM (numéros de script) : avancée testée à l'arrivée, sortie demandée
const PROGRESS = 0x4055
const EXITED = 0x40aa

export function distortionShortcut(compiler: Compiler, game: Sources, zones: ZoneHeader[]): number {
  const part = (name: string, id: number): number => {
    const z = zones.find((x) => x.name === name)!
    return compiler.add({ file: z.scripts, at: scriptEntries(game.file(z.scripts))![id - 1], bank: z.texts, common: true })
  }
  const boss = part('D34R0109', 5)
  const beast = part('D34R0110', 5)
  const leave = part('D34R0110', 3) // « sortir ? » : reposée tant que la réponse est non
  const at = (n: number): number => scriptPtr(FILE, n)
  const put = (n: number, ir: IrInstr[]): void => void (compiler.ir.scripts[String(at(n) - ROM_BASE)] = ir)
  put(0, [['call', boss], ['call', beast], ['goto', at(1)]])
  put(1, [['call', leave], ['compare_var_to_value', sinnohVar(EXITED), 1], ['goto_if', 1, at(2)], ['goto', at(1)]])
  put(2, [['setvar', sinnohVar(PROGRESS), 1], ['releaseall'], ['end']])
  return at(0)
}
