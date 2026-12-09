import type { IrInstr } from './scriptIr'

// Garde-fous du moteur de scripts : un PNJ ne doit jamais garder le joueur prisonnier d'un dialogue.

export const VAR_PARTY_SLOT = 0x8004 // case d'équipe choisie (gSpecialVar_0x8004)
export const PARTY_CANCEL = 0xff // « rien choisi » : les scripts testent 0x8004 >= 6

// Un special qui ouvre l'écran « choisir un monstre de l'équipe » (échanges, Masseuse de noms, tuteurs, Maniaque des capacités) :
// reconnu par la forme du script, pas par son numéro (il change d'une ROM à l'autre). Il est suivi de waitstate, puis le script
// compare la case choisie (0x8004, ou la variable où il l'a copiée) à 6 = taille de l'équipe, ou la copie et rend la main.
export function isPartyPick(code: IrInstr[], idx: number): boolean {
  if (code[idx + 1]?.[0] !== 'waitstate') return false
  const vars = new Set([VAR_PARTY_SLOT])
  for (let j = idx + 2; j < Math.min(code.length, idx + 8); j++) {
    const [op, a, b] = code[j]
    if (op === 'lock' || op === 'lockall' || op === 'faceplayer') continue
    if (op === 'copyvar' && vars.has(b)) {
      vars.add(a)
      if (code[j + 1]?.[0] === 'return') return true
      continue
    }
    return op === 'compare_var_to_value' && vars.has(a) && b === 6
  }
  return false
}

// Boucle sans fin : le même message revient encore et encore, dans le même état (variables, drapeaux), alors que le joueur
// n'a rien décidé entre-temps (special non géré qui renvoie toujours la même réponse). Un même message dans un autre état
// (ex. « X range l'objet » pour trois objets d'affilée) n'est pas une boucle. Les vrais menus (oui/non, choix, specials connus) remettent le compte à zéro.
export class LoopGuard {
  private decisions = 0
  private seen = new Map<string, { at: number; n: number }>()
  constructor(private readonly limit = 3) {}

  decision(): void {
    this.decisions++
  }

  // vrai = ce message tourne en rond : il faut arrêter le script
  shown(textPtr: number, state = ''): boolean {
    const key = `${textPtr}|${state}`
    const s = this.seen.get(key)
    if (!s || s.at !== this.decisions) {
      this.seen.set(key, { at: this.decisions, n: 1 })
      return false
    }
    s.n++
    return s.n >= this.limit
  }
}

// Attente d'une animation de la carte (mouvement, fondu, porte) avec une limite : si l'animation ne finit jamais
// (fondu remplacé par un autre, objet disparu...), le script reprend quand même au lieu de figer la boîte de dialogue.
export function capWait(p: Promise<unknown> | undefined, ms: number, what: string): Promise<void> {
  if (!p) return Promise.resolve()
  return new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      console.warn(`Script : ${what} sans fin, on continue (${ms} ms)`)
      resolve()
    }, ms)
    const done = (): void => {
      clearTimeout(timer)
      resolve()
    }
    p.then(done, done)
  })
}
