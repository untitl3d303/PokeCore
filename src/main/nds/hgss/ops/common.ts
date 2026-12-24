// Scripts communs, Centres, magasins, casino, accueil.
// Commandes propres à HeartGold (HGSS_OWN + numéro) ou jumelles dont le sens change -> instructions du moteur.
import type { IrInstr } from '../../../../shared/scriptIr'
import { ASK } from '../../../../shared/sinnohRun/extras'
import type { Translate, TranslateCtx } from '../../gen4/ops/types'
import { HGSS_OWN } from '../hgssScripts'

const own = (n: number): number => HGSS_OWN + n

// Sans effet : animations et liaison entre consoles (jumelles 97, 11c, f7), globe (1c2), fenêtre de sauvegarde (251),
// appel reçu (1ae), carte de la montre (324), créatures de la pension (2cb), temps du concours (315)
// masquer la sauvegarde (252), attentes de liaison (101, 11b), mot choisi (1ee), épidémies (1cf), Téléphone (1af),
// réaction de la créature qui suit (2dc), icône d'attente (18d), cadeau retiré (32c)
const SILENT = new Set([
  0xa2, 0x151, 0x122, 0x205, 0x2c1, 0x2c2, 0x135, 0x150, 0x245, 0x21b, 0x18d, 0x18e, 0x2bb, 0x204, 0x2d6, own(0x32c),
  0x298, own(0x32e), own(0x17a), own(0x1eb), own(0x1a9), own(0x329), own(0x328), own(0x1ae), own(0x1af), own(0x324), own(0x2cb), own(0x2dc)
])

// Question -> rang de la réponse : [rang de l'argument, valeur de début de partie]
const ANSWER = new Map<number, [number, number]>([
  [own(0x348), [1, 0]], // genre de carte, demandé au retour d'une liaison
  [own(0x33b), [1, 0]], // forme particulière d'un monstre : aucune
  [own(0x8e), [1, 0]], // téléphone : aucune revanche demandée
  [own(0x32d), [0, 0]], // aucun cadeau de Maman
  [own(0x1ed), [0, 0]], // saisie de phrase : annulée
  [own(0x1ec), [1, 0]], // idem, pour les lettres et messages
  [0xf2, [3, 4]], [0xf3, [3, 4]], // liaison : « annulée », le script dit de revenir
  [0x2a4, [0, 0]], [0x323, [0, 0]], [0x2a3, [0, 0]], // salle Wi-Fi : rien à signaler
  [0x2d7, [0, 0]], // blocs de sauvegarde en plus : aucun
  [own(0x2f1), [1, 0]], // Éclate-Roc : pas d'objet sous le rocher
  [0x12d, [0, 1]], // sauvegarde demandée : faite (la partie s'enregistre d'elle-même)
  [0x12c, [0, 3]], // état du fichier de sauvegarde : normal
  [own(0x230), [1, 1]], // geste de la créature pour une capacité : fini (le script l'attend)
  [own(0x32b), [1, 0]], // cadeau de Maman en attente : aucun
  [own(0x338), [0, 0]], // Parc Safari relié à un ami : non
  [0x207, [0, 0]], // numéro du joueur en liaison (Centres) : personne
  [0x27f, [0, 0]], // toutes les expressions à la mode apprises : non
  [0x1e8, [0, 0]], // {#Dex} de Johto complet : le compte n'est pas tenu
  [0x27d, [0, 0xffff]], // nouvelle expression à la mode : plus aucune
  [own(0x327), [1, 0]], // Maison des Dresseurs : aucun dresseur reçu d'un ami
  [own(0x344), [0, 0]] // Kyogre et Groudon venus d'un autre jeu : non
])

// Services qui ne sont pas là (liaison, maîtres de la Zone de Combat, Pokéathlon, parc) :
// le script s'arrête poliment.
const CLOSED = new Set([
  0x11f, 0x120, // évaluation du {#Dex} de Johto : les comptes ne sont pas tenus
  0x154, 0xb3, 0x253, 0x254, 0x256, 0x26e, 0x2b2, 0x300, 0x30e, 0x203, // 0x203 : salles en liaison
  own(0x2e9)
])

const RULES_FILE = 4 // comptoirs de liaison ; réplique 29 : « à bientôt »
const MYSTERY_FILE = 144 // livreur du cadeau mystère

export const translateCommon: Translate = (t) => {
  const { a, v, isVar, push, text } = t
  const cmd = t.c.cmd
  const bye = (line?: number): 'end' => {
    const said: IrInstr[] = line === undefined ? [] : [['message', text(t.bank, line)], ['waitbuttonpress']]
    push(...said, ['closemessage'], ['releaseall'], ['end'])
    return 'end'
  }
  if (SILENT.has(cmd)) return undefined
  const answer = ANSWER.get(cmd)
  if (answer) return push(['setvar', v(answer[0]), answer[1]])
  if (CLOSED.has(cmd)) return bye()
  switch (cmd) {
    case own(0x30c): return push(['jovoltorb']) // Casino : Voltorbataille (ces versions n'ont pas la machine à sous)
    case 0x21: return push(['joflagvar', v(0), v(1)]) // drapeau dont le numéro est dans une variable
    case 0x1e9: return push(['dsask', v(0), ASK.nationalDone])
    case 0x2ff: return push(['dsask', v(1), ASK.hiddenPower, v(0)]) // type de Puissance Cachée : (place, réponse)
    case 0x302: return push(['dsformsowned', v(0), v(1), v(2), v(3), v(4)])
    case 0x303: return push(['dsformcount', v(0), v(1)])
    case 0x304: return push(['dssetform', v(0), v(1), v(3)])
    case own(0x2a4): return push(['dsform', v(0), v(1)])
    case 0x2dd: return push(['dsfindspecies', v(0), v(1)])
    case own(0x22): return push(['joflagclear', v(0)]) // retire le drapeau désigné par une variable
    case 0x2cb: return push(['dscountspecies', v(0), v(1)])
    case own(0x30b): return push(['joradio', v(1), a[0]]) // tel air passe-t-il à la radio ? (Ronflex)
    // 0x176 montre, 0x177 cache sans retirer : le personnage caché barre toujours et se laisse examiner
    case 0x1b1: return push(['joveil', v(0), 0])
    case 0x1b2: return push(['joveil', v(0), 1])
    case own(0x31e): case 0x31d: return bye(t.file === RULES_FILE ? 29 : undefined) // liaison : règles, équipe
    case 0x2a: return push(isVar(1) ? ['copyvar', v(0), v(1)] : ['setvar', v(0), a[1]])
    case 0x21d: return a[0] < 2 ? push(['setvar', v(2), 0]) : bye() // groupe d'amis : aucun
    case own(0x1b8): return t.file === MYSTERY_FILE ? bye() : null // jamais atteint : aucun cadeau mystère
    case own(0x30e): return push(['dsmart']) // boutique sans article : elle s'ouvre sur « Vendre »
    case own(0x354): case 0x347: { // étage du grand magasin (0 = sous-sol)
      const bank = t.items()?.banks.menu
      return bank === undefined || bank < 0 ? 'stop' : push(['dsstr', a[0], text(bank, a[1] === 0 ? 122 : 115 + a[1]), 0, 0])
    }
    case own(0x174): return push(['joDayTail', v(0)]) // pension : nom du dernier confié
    // résumé d'un monstre seulement consulté : rien à montrer ni à relire
    case own(0x160): case own(0x161): return a[0] === 0 ? undefined : null
  }
  return null
}
