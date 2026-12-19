// Maison Piège (Émeraude) : la porte de sortie de chaque énigme se lit en la regardant (case de comportement « porte de la
// Maison Piège »). Le jeu lance alors un script qui n'est branché sur aucune carte (choix dans le code) : on le retrouve par sa forme,
// verrouillage de tout puis copie de la variable « niveau de la Maison Piège » (la même dans les deux ROM), puis comparaison.
import { EM_ONLY } from '@shared/gameProfile'
import type { BgEvent } from '@shared/mapEvents'
import { buildTable } from './gbaScripts'
import type { Reader } from './gbaMaps'

export const TRICK_DOOR_BEHAVIOR = EM_ONLY | 0x8c // MB_TRICK_HOUSE_PUZZLE_DOOR
const VAR_TRICK_HOUSE_LEVEL = 0x4044
const VAR_0x8000 = 0x8000
const ROM_BASE = 0x08000000
const cache = new WeakMap<Buffer, number>()

export function trickDoorScript(r: Reader): number {
  const known = cache.get(r.rom)
  if (known !== undefined) return known
  const table = buildTable('emerald')
  const op = (name: string): number => table.findIndex((o) => o.name === name)
  const [lock, copy, cmp] = [op('lockall'), op('copyvar'), op('compare_var_to_value')]
  const pat = [lock, copy, VAR_0x8000 & 255, VAR_0x8000 >> 8, VAR_TRICK_HOUSE_LEVEL & 255, VAR_TRICK_HOUSE_LEVEL >> 8, cmp, VAR_0x8000 & 255, VAR_0x8000 >> 8, 0, 0]
  let found = 0
  let hits = 0
  if (pat.every((b) => b >= 0)) {
    const rom = r.rom
    for (let i = 0; i + pat.length <= rom.length; i++) {
      let ok = true
      for (let k = 0; k < pat.length && ok; k++) ok = rom[i + k] === pat[k]
      if (ok) { found = ROM_BASE + i; hits++ }
    }
  }
  const res = hits === 1 ? found : 0 // plusieurs candidats : on n'invente rien
  cache.set(r.rom, res)
  return res
}

// Un panneau « face à la porte » par case porte de la carte (pas de script trouvé : aucun).
export function trickDoorEvents(r: Reader, behaviors: number[], width: number): BgEvent[] {
  if (!behaviors.includes(TRICK_DOOR_BEHAVIOR)) return []
  const script = trickDoorScript(r)
  if (!script) return []
  const out: BgEvent[] = []
  behaviors.forEach((b, i) => { if (b === TRICK_DOOR_BEHAVIOR) out.push({ x: i % width, y: Math.floor(i / width), kind: 0, script }) })
  return out
}
