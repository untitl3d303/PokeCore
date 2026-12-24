// Commandes de script propres à HeartGold (sans jumelle de Platine) utiles aux dialogues -> instructions du moteur.
// Les effets purement visuels sont sans effet ; les questions reçoivent la réponse d'un début de partie (pas de téléphone,
// pas de jetons). Tout le reste arrête le script.
import { APRICORN_FIRST_DS } from '../../../shared/johtoApricorns'
import { jumpTarget, scriptEntries, endsFlow, CMD_CALL, CMD_MOVE, CMD_RETURN } from '../gen4/gen4Scripts'
import type { Translate, TranslateCtx } from '../gen4/ops/types'
import { HGSS_OWN, readHgssCommand } from './hgssScripts'

const CMD_CALL_IF = 0x1d
const TEMP = 0x8fe2 // variable temporaire (non sauvegardée)
const ASK_BANK = 0x1b6
const MENU_STD = 0x2ed // menu dont les entrées viennent de la banque des menus
const MENU_OWN = 0x2ee // menu dont les entrées viennent de la banque du script

// Créature qui suit (jouée par ops/follower, essayé avant : ici seulement le reste), fenêtres de points, écran du bas, photo, secousse, téléphone (aucun) : rien à montrer
const SKIPPED = new Set([
  0x25a, 0x25b, 0x25c, 0x25d, 0x25e, 0x25f, 0x260, 0x261, 0x256, 0x257, 0x258, 0x30f, // créature qui suit
  0x2ea, 0x2eb, 0x32f, // écran tactile
  0x74, 0x76, 0x231, 0x267, 0x310, 0x1e6, 0x1ea, // fenêtre de points, secousse, photo, modules de code, sans effet
  0x92, 0x94, 0x95, 0x1ce, // numéros et appels du téléphone
  0x200, 0x201 // déplacement du joueur suspendu le temps d'une sauvegarde
])
// Question sur la partie -> rang de l'argument qui reçoit 0 : (2d9 : ops/follower), album plein, assez de jetons,
// numéro enregistré, créature suiveuse particulière
const ZERO: Record<number, number> = { 0x2d9: 0, 0x26a: 0, 0x214: 0, 0x93: 1, 0x2ba: 2 }

const menus = new WeakMap<Buffer, Map<number, boolean | null>>()

// Pour chaque « ajouter une entrée », la sorte du menu ouvert avant elle en suivant les sauts (null : les deux).
function menuKinds(buf: Buffer): Map<number, boolean | null> {
  let out = menus.get(buf)
  if (out) return out
  menus.set(buf, (out = new Map()))
  const seen = new Set<string>()
  // position, menu ouvert, adresses de retour : un menu ouvert dans un sous-script reste ouvert au retour
  const todo: [number, boolean | undefined, number[]][] = (scriptEntries(buf) ?? []).map((at) => [at, undefined, []])
  while (todo.length) {
    let [at, std, back] = todo.pop()!
    for (;;) {
      const key = `${at}:${std}:${back}`
      if (seen.has(key)) break
      seen.add(key)
      const c = readHgssCommand(buf, at)
      if (!c) break
      if (c.cmd === HGSS_OWN + MENU_STD) std = true
      else if (c.cmd === HGSS_OWN + MENU_OWN) std = false
      else if (c.cmd === HGSS_OWN + 0x2ef && std !== undefined) out.set(c.at, out.has(c.at) && out.get(c.at) !== std ? null : std)
      if (c.cmd === CMD_RETURN && back.length) todo.push([back[back.length - 1], std, back.slice(0, -1)])
      const to = jumpTarget(c)
      if (to !== null && c.cmd !== CMD_MOVE) {
        const call = c.cmd === CMD_CALL || c.cmd === CMD_CALL_IF
        if (!call) todo.push([to, std, back])
        else if (back.length < 4) todo.push([to, std, [...back, c.next]])
        if (c.cmd === CMD_CALL) break // la suite est reprise au retour
      }
      if (endsFlow(c.cmd)) break
      at = c.next
    }
  }
  return out
}

// Banque d'un « message d'une autre banque » : le nombre écrit, ou celle demandée juste avant par 0x1b6.
function externBank(t: TranslateCtx): number | null {
  const [bank] = t.a
  if (!t.isVar(0)) return bank
  for (let at = t.c.at - 6; at >= 0 && at >= t.c.at - 64; at--) {
    if (t.buf.readUInt16LE(at) !== ASK_BANK || t.buf.readUInt16LE(at + 4) !== bank) continue
    const rank = t.buf.readUInt16LE(at + 2)
    return t.stdMsg?.()[rank] ?? null
  }
  return null
}

export const translateHgss: Translate = (t) => {
  if (t.c.cmd < HGSS_OWN) return null
  const cmd = t.c.cmd - HGSS_OWN
  const { a, v, isVar, push, text } = t
  if (SKIPPED.has(cmd)) return undefined
  if (ZERO[cmd] !== undefined) return push(['setvar', v(ZERO[cmd]), 0])
  switch (cmd) {
    case 0x84: { // phrase pour un héros, phrase pour une héroïne
      if (a[1] === a[0]) return push(['message', text(t.bank, a[0])])
      if (a[1] !== a[0] + 1) return 'stop'
      return push(['dsgender', TEMP], ['dsmsg', TEMP, text(t.bank, a[0])])
    }
    case ASK_BANK: {
      const bank = isVar(0) ? undefined : t.stdMsg?.()[a[0]]
      return bank === undefined ? 'stop' : push(['setvar', v(1), bank])
    }
    case 0x1b8: { // banque, numéro de message
      const bank = externBank(t)
      if (bank === null) return 'stop'
      return push(isVar(1) ? ['dsmsg', v(1), text(bank, 0)] : ['message', text(bank, a[1])])
    }
    case 0x2ec: return push(['dsyesno', v(0)]) // oui / non sur l'écran du bas
    case MENU_STD: case MENU_OWN: return push(['dsmenu', v(4), a[3]]) // place, curseur, annulable, réponse
    case 0x2ef: { // texte, aide, valeur
      const std = menuKinds(t.buf).get(t.c.at)
      const bank = std === false ? t.bank : std ? t.items()?.banks.menu : undefined
      return bank === undefined || isVar(0) ? 'stop' : push(['dsentry', v(2), text(bank, a[0])])
    }
    case 0x2f0: return push(['dsshow'])
    case 0x211: case 0x2d7: return push(['dsfirstmon', v(0)]) // premier monstre en état de se battre
    case 0x29c: { // emplacement, type : son nom
      const bank = t.items()?.banks.types
      return bank === undefined || bank < 0 ? 'stop' : push(['dsstr', a[0], text(bank, 0), v(1), isVar(1) ? 1 : 0])
    }
    case 0x29d: return push(['dscount', v(0), v(1)]) // nombre d'exemplaires d'un objet du Sac
    case 0xbb: return push(['dsonbike', v(0)]) // état du joueur : 0 à pied, 1 à vélo
    // Noigrumes : secouer l'arbre, sa couleur, ranger le fruit, son nom
    case 0x26f: return push(['dsapripick', v(0)])
    case 0x270: return push(['dsapricolor', v(0)])
    case 0x271: return push(['dsaprigive', v(0), v(1), v(2)])
    case 0x272: {
      const bank = t.items()?.banks.items
      return bank === undefined ? 'stop' : push(['dsstr', a[0], text(bank, APRICORN_FIRST_DS), v(1), isVar(1) ? 1 : 0])
    }
    // Fargas : nombre commandé, oubli de la commande, {#Ball} fabriquée, Noigrumes en poche, choix à lui confier
    case 0x2df: return push(['dskurtcount', v(0)])
    case 0x2e0: return push(['dskurtclear'])
    case 0x2e1: return push(['dskurtball', v(0)])
    case 0x2e2: return push(['dsapritotal', v(0)])
    case 0x2e3: {
      const bank = t.items()?.banks.items
      return bank === undefined ? 'stop' : push(['dskurtorder', text(bank, APRICORN_FIRST_DS)])
    }
  }
  return 'stop'
}
