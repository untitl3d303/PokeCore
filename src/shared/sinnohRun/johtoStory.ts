// Scènes d'histoire du Puits Ramoloss à la Ligue.
// Instructions « jo... » de Johto jouées par runScript (écrites par nds/hgss/ops/story).
import { tr } from '../lang/tr'
import { fillDs } from '../sinnohOps'
import { SINNOH_TRAINER, sinnohFlag } from '../sinnohFlags'
import type { SinnohOp } from './types'

// Première Électrode : drapeau du générateur arrêté, drapeau qui cache la paire, numéros des deux personnages
const GENERATOR = 0x96b
const ELECTRODE_HIDE = 0x1f5
const ELECTRODE_OBJECTS = [9, 12]
// Drapeaux des quatre puzzles des Ruines d'Alpha, à la file
const PUZZLE_FLAG = 0x977
// Textes du mot de passe de Marina dans sa banque : trois choix par émission
const BUENA_FIRST = 40

// instruction -> service de la partie, rangs des arguments passés, rang de la variable qui reçoit la réponse
const SERVICES: Record<string, [string, number[], number?]> = {
  jotutor: ['johtoheadbutt', [0], 1],
  jopichu: ['johtopichu', []],
  jounown: ['johtounown', [0], 1], // formes du centre de recherche : (question, réponse)
  jomongender: ['johtogender', [0], 1],
  joevs: ['johtoevs', [1], 0],
  jorelearn: ['johtorelearn', [1], 0]
}

export const johtoStoryOp: SinnohOp = async (op, a, c) => {
  const { vars, host, state, flags } = c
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
    case 'jotag': { // a = [partenaire, adversaire, adversaire, drapeaux à remettre si le combat est perdu]
      c.decision()
      await story('sinnohally', [value(a[0])])
      const won = host.trainerBattle ? await host.trainerBattle(SINNOH_TRAINER + value(a[1]), SINNOH_TRAINER + value(a[2])) : true
      state.result = 1
      if (won) return true
      for (const flag of a.slice(3)) flags.add(flag)
      return 'end'
    }
    case 'joelectrode': { // a = [variable : rang de la paire, 1 à 3] ; vaincue ou capturée, elle disparaît
      const n = (vars[a[0]] ?? 0) - 1
      if (n < 0 || n > 2 || (state.result !== 1 && state.result !== 4)) return true
      flags.add(sinnohFlag(GENERATOR + n))
      flags.add(sinnohFlag(ELECTRODE_HIDE + n))
      for (const id of ELECTRODE_OBJECTS) host.showObject?.(id + n, false)
      return true
    }
    case 'jotypes': { // a = [type 1, type 2, case]
      const types = await story('johtotypes', [value(a[2])])
      vars[a[0]] = types & 0xff
      vars[a[1]] = types >> 8
      return true
    }
    case 'joentry': { // a = [valeur, premier texte de la banque, variable du numéro]
      state.menu?.values.push(value(a[0]))
      state.menu?.labels.push(fillDs(c.textAt(a[1] + value(a[2])), state).replace(/\n+/g, ' '))
      return true
    }
    case 'jocontest': await story('johtocondition', [value(a[0]), a[1], value(a[2])]); return true
    case 'jobuena': { // a = [variable du premier choix, variable du bon rang] ; change chaque jour
      const day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000) % 30
      vars[a[0]] = BUENA_FIRST + 3 * Math.floor(day / 3)
      vars[a[1]] = day % 3
      return true
    }
    case 'jounownhint': { // a = [salle] : le message du mur en lettres du jeu
      await host.ds?.('jounownhint', a[0])
      return true
    }
    case 'jovoltorb': { // table de Voltorbataille
      c.decision()
      if (((await host.ds?.('jovoltorb')) ?? 0) < 0) await c.show(tr('La table de jeu ne peut pas être affichée.', 'The game table cannot be shown.'))
      return true
    }
    case 'jopuzzle': { // a = [drapeau du puzzle] ; la fenêtre répond 1 résolu, 0 quitté, -1 impossible à montrer
      c.decision()
      const r = (await host.ds?.('jopuzzle', a[0] - sinnohFlag(PUZZLE_FLAG))) ?? -1
      if (r === 1) flags.add(a[0])
      if (r >= 0) return true
      // images illisibles : le joueur n'est pas bloqué
      await c.show(tr('Ce puzzle de dalles ne peut pas être affiché.\nLe considérer comme résolu ?', 'This tile puzzle cannot be shown.\nConsider it solved?'))
      if (await host.yesNo()) flags.add(a[0])
      return true
    }
  }
  return null
}
