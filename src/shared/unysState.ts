// Ce que les scripts d'Unys gardent pendant qu'ils tournent : pile, photo de la partie au départ (un script coupé n'a pas
// de trace), dons en attente (remis à la fin du script), personnages montrés, caméra, poignées de portes.
import type { DsContext } from './sinnohOps'
import { UNYS_PAIR } from './unysFlags'

export interface UnysState {
  stack: number[]
  unread: boolean // un message est affiché et aucune touche n'a encore été attendue
  flags: Set<number> // comme au début du script, ou au dernier point de non-retour
  vars: Record<number, number>
  shown: Map<number, boolean> // personnages montrés ou cachés par ce script -> visibles avant
  made: Set<number> // personnages créés par ce script
  items: Map<number, number> // objets reçus (ou donnés, négatif), pas encore dans le Sac
  money: number
  pan: [number, number] // décalage de la caméra, en cases
  handles: [number, number][] // portes prises en main
  kept: Record<number, number> // variables du script, pendant un changement de carte
  aside?: { stack: number[]; vars: Record<number, number> } // pendant le script que la carte rejoue après un combat
  origin: [number, number] // case de la matrice où commence la carte
  zone: number | null // zone où se trouve le joueur
  camera?: boolean // caméra de scène en marche
  rode?: boolean // un trajet vient d'être montré : le fondu au noir qui suit est sauté
  dark?: boolean // écran éteint par le script
  box?: boolean // fenêtre de l'argent ouverte
}

const freshUnys = (): UnysState => ({ stack: [], unread: false, flags: new Set(), vars: {}, shown: new Map(), made: new Set(), items: new Map(), money: 0, pan: [0, 0], handles: [], kept: {}, origin: [0, 0], zone: null })

export const unysState = (c: DsContext): UnysState => (c.state.unys ??= freshUnys())

const photo = (s: UnysState, c: DsContext): void => {
  s.flags = new Set(c.flags)
  s.vars = { ...c.vars }
  s.shown.clear()
}

export function beginUnys(c: DsContext, zone: number | null = null, origin: [number, number] = [0, 0]): void {
  c.state.unys = { ...freshUnys(), zone, origin }
  photo(c.state.unys, c)
}

/** Point de non-retour (fin du script, monstre reçu, changement de carte) : le Sac et l'argent suivent, un arrêt ne revient pas avant. */
export async function commitUnys(c: DsContext): Promise<void> {
  const s = unysState(c)
  const [items, money] = [[...s.items], s.money]
  s.items.clear()
  s.money = 0
  for (const [item, n] of items) if (n) await c.host.story?.(n > 0 ? 'additem' : 'removeitem', [item, Math.abs(n)])
  if (money) await c.host.story?.(money > 0 ? 'addmoney' : 'removemoney', [Math.abs(money)])
  photo(s, c)
}

/** Script coupé : drapeaux, variables et personnages comme sur la photo ; ce qui attendait n'est pas donné. */
export function undoUnys(c: DsContext): void {
  const s = unysState(c)
  c.flags.clear()
  for (const f of s.flags) c.flags.add(f)
  for (const k of Object.keys(c.vars)) if (!(Number(k) in s.vars)) delete c.vars[Number(k)]
  Object.assign(c.vars, s.vars)
  for (const [id, was] of s.shown) c.host.showObject?.(id, was)
  s.items.clear()
  s.money = 0
}

/** Zone (numéro + 1) où le partenaire était un habitant. */
export const unysPairHere = (vars: Record<number, number>, zone: number | null): boolean => zone === null || zone + 1 === (vars[UNYS_PAIR.zone] ?? 0)

// Codes d'arrêt qui ne sont pas un numéro de commande
export const UNYS_COMBAT = -1 // combat
export const UNYS_LOST = -2 // script ou commande illisible
export const UNYS_ITEM = -3 // objet propre à la 5e génération

/** Nom d'une commande pas faite : « 71 », « 1005@12 » (module de lieu), « combat ». */
export const unysStopName = (code: number): string =>
  code === UNYS_COMBAT ? 'combat' : code === UNYS_LOST ? 'illisible' : code === UNYS_ITEM ? 'objet' : code >= 100000 ? `${code % 100000}@${Math.floor(code / 100000)}` : String(code)

/** Image, caméra et fenêtre de l'argent comme hors d'un script. */
export async function clearStage(c: DsContext): Promise<void> {
  const s = unysState(c)
  if (s.camera) {
    c.host.camera?.remove()
    await c.host.ds?.('cam3d', 5)
  }
  if (s.dark) await c.host.fade?.(0)
  if (s.box) await c.host.ds?.('box', 1, 0, '', '')
  s.camera = s.dark = s.box = false
}

/** Arrêt propre : la partie revient à la dernière photo, l'écran et la caméra aussi, le joueur est rendu. */
export async function stopUnys(c: DsContext, code: number): Promise<'end'> {
  const { host } = c
  const s = unysState(c)
  if (s.unread) await host.waitButton?.()
  s.unread = false
  undoUnys(c)
  await host.waitMovement?.(0)
  await clearStage(c)
  host.unsupported?.(unysStopName(code))
  host.closeText?.()
  host.release()
  return 'end'
}
