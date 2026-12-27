// Scripts d'Unys, stades : tirage des visiteurs du jour et dresseurs posés sur les habitants.
import type { SinnohOp } from './sinnohRun/types'

export const UNYS_FOE_VARS = 0x7d00 // une par habitant : ce qu'il doit devenir (0 : rien)
const NPCS = 64
const [FIRST, COUNT] = [0x50, 52] // fiches tirées au sort dans la table

export const unysCityOp: SinnohOp = async (op, a, c) => {
  const { vars, host } = c
  switch (op) {
    case 'u_six': { // six fiches différentes
      const left = Array.from({ length: COUNT }, (_, i) => FIRST + i)
      for (const v of a) vars[v] = left.splice(Math.floor(Math.random() * left.length), 1)[0]
      return true
    }
    case 'u_foes': // [valeur, script, apparence (0 : la même)]...
      for (let npc = 0; npc < NPCS; npc++) {
        const value = vars[UNYS_FOE_VARS + npc]
        if (!value) continue
        for (let i = 0; i + 2 < a.length; i += 3) if (a[i] === value) await host.ds?.('foe', npc, a[i + 1], a[i + 2])
        vars[UNYS_FOE_VARS + npc] = 0
      }
      return true
  }
  return null
}
