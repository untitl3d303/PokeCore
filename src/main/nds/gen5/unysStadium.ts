// Table des dresseurs des stades : (classement, rang, apparence, dresseur), lue dans la ROM et contrôlée en entier.
import type { NdsRom } from '../ndsRom'
import { openScripts } from './unysScriptGame'
import { isUnysVariable } from '../../../shared/unysLooks'

const ARCHIVE = 'a/2/0/6' // un seul fichier, non compressé
const RECORD = 8

export interface StadiumTrainer {
  group: number
  rank: number
  model: number
  trainer: number
}

/** null : le fichier n'a pas la forme attendue (dresseur sans équipe, apparence variable ou fiche coupée). */
export function stadiumTrainers(rom: NdsRom): StadiumTrainer[] | null {
  const b = rom.narc(ARCHIVE)[0]
  if (!b?.length || b.length % RECORD) return null
  const { list } = openScripts(rom).trainers()
  const out = Array.from({ length: b.length / RECORD }, (_, i) => {
    const [group, rank, model, trainer] = [0, 2, 4, 6].map((o) => b.readUInt16LE(i * RECORD + o))
    return { group, rank, model, trainer }
  })
  return out.every((t) => t.model > 0 && t.model < 0x1000 && !isUnysVariable(t.model) && list[t.trainer]?.party.length) ? out : null
}
