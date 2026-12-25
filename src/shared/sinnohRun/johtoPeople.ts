// Personnages et créatures de Johto : instructions « jo... » jouées par runScript (écrites par nds/hgss/ops/people).
import { agreePlayer, pronounOf } from '../pronoun'
import { sinnohFlag } from '../sinnohFlags'
import type { SinnohOp } from './types'

const JOHTO_ENGAGED = sinnohFlag(0xa4) // un combat fixe est en cours : lu par le script de chargement au retour

export const JOHTO_ROCKET_COSTUME = 0x50300 // drapeau : déguisement Rocket porté
export const JOHTO_ROAMER = 0x50310 // + numéro : créature errante libérée
// Légendaires que les scripts font combattre (entrée en scène et musique à part)
const LEGENDS = new Set([144, 145, 146, 150, 243, 244, 245, 249, 250, 377, 378, 379, 380, 381, 382, 383, 384, 483, 484, 487])

// instruction -> service de la partie, rangs des arguments passés, rang de la variable qui reçoit la réponse
const SERVICES: Record<string, [string, number[], number?]> = {
  joloan: ['johtoloan', [0, 1]],
  joloancheck: ['johtoloancheck', [0, 1], 2],
  joloanreturn: ['johtoloanreturn', [0]],
  jokenya: ['johtokenya', [1, 2], 0],
  jokenyaany: ['johtokenyaany', [], 0],
  jotakemail: ['johtotakemail', [0]],
  jomine: ['johtomine', [0], 1],
  jodeoxys: ['johtodeoxys', [0]],
  joseen: ['johtoseen', [0]],
  jotogepi: ['johtotogepi', []]
}

export const johtoPeopleOp: SinnohOp = async (op, a, c) => {
  const { vars, host, state } = c
  const value = (v: number): number => (v >= 0x4000 ? vars[v] ?? 0 : v)
  const story = async (name: string, args: number[]): Promise<number> => (await host.story?.(name, args)) ?? 0
  const service = SERVICES[op]
  if (service) {
    const [name, ranks, dest] = service
    const r = await story(name, ranks.map((i) => value(a[i])))
    if (dest !== undefined) vars[a[dest]] = r
    return true
  }
  switch (op) {
    case 'jowild': { // combat fixe ; réponse gardée comme la DS : 1 gagné, 4 capturé, 5 fuite
      c.decision()
      const species = value(a[0])
      const shiny = value(a[2]) === 1
      if (shiny) await story('johtoshiny', [1])
      const r = host.wildBattle ? await host.wildBattle(species, value(a[1]), 0, LEGENDS.has(species)) : 4
      if (shiny) await story('johtoshiny', [0])
      state.result = r === 1 ? 1 : r === 7 ? 4 : 5
      if (r === 2) c.flags.delete(JOHTO_ENGAGED) // sinon la carte croirait la créature vaincue
      return r === 2 ? 'end' : true // 2 = perdu : le script s'arrête, comme pour un dresseur
    }
    case 'joperson': { // personnage, variables x et y, origine de la carte
      const at = (await host.ds?.('johtoPerson', value(a[0]))) ?? -1
      vars[a[1]] = at < 0 ? 0 : (at % 1024) + a[3]
      vars[a[2]] = at < 0 ? 0 : Math.floor(at / 1024) + a[4]
      return true
    }
    case 'jokept': vars[a[0]] = state.result === 1 || state.result === 4 ? 0 : 1; return true
    // a[2] : phrase de l'ami ou de sa famille, choisie d'après le héros dessiné puis accordée au joueur ; sinon, le pronom choisit
    case 'jogender': await c.show(a[2] ? agreePlayer(c.textAt(a[host.gender?.() === 1 ? 1 : 0]), pronounOf(host)) : c.textAt(a[pronounOf(host)])); return true
  }
  return null
}
