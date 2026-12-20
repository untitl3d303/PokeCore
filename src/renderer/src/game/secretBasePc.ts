// Bases secrètes : ordinateur de la base (décorer, déménager), pose et retrait des décorations, boutique de décorations.
import { tr } from '@shared/lang/tr'
import { canPlace, cellsOf, decorAt, PERM, type DecorDef, type GridView } from '@shared/decorations'
import { SB_API, type PlacedDeco } from '@shared/secretBase'
import { setMatSounds } from './secretBaseMatFx'
import { decorSpriteSpots, setDecorSpriteSpots, type DecorSpriteSpot } from './decorSprites'

export { roomHoldsDolls } from '@shared/decorations'
export interface SbUi {
  say: (text: string) => Promise<void>
  yesNo: () => Promise<boolean>
  menu: (options: string[]) => Promise<number> // -1 = annulé
}
export interface SbGrid {
  width: number
  height: number
  tileBehavior?: (tile: number) => number | undefined // comportement d'un bloc de décoration (tapis, bureaux)
  blocks?: number[] // blocs d'origine de la carte
  attr?: number[] // comportements d'origine (wildAttr)
  coll: number[] // collisions d'origine
  exit?: { x: number; y: number }
}
export interface SbPcDeps {
  grid: () => SbGrid | null
  setMetatile: (x: number, y: number, id: number, impassable: boolean) => void
  moveOut: () => Promise<void>
}

const api = (code: number, a = 0, b = 0): Promise<{ result: number; str?: Record<number, string> } | null> => window.api.daycareSpecial(code, a, b)

export interface DecorState {
  catalog: DecorDef[]
  inv: Record<number, number>
  placed: PlacedDeco[]
  room?: PlacedDeco[] // poupées et coussins de la chambre
  roomMap?: { group: number; index: number } | null // carte de la chambre décorée
}
export interface RoomRef {
  group: number
  index: number
}
const sameRoom = (s: DecorState, r: RoomRef): boolean => !!s.roomMap && s.roomMap.group === r.group && s.roomMap.index === r.index
const placedIn = (s: DecorState, id: number): number => s.placed.filter((p) => p.id === id).length + (s.room ?? []).filter((p) => p.id === id).length // le stock est partagé
export async function sbDecorState(): Promise<DecorState> {
  try {
    return JSON.parse((await api(SB_API.deco))?.str?.[0] ?? '') as DecorState
  } catch {
    return { catalog: [], inv: {}, placed: [] }
  }
}

let pending: DecorDef | null = null // décoration choisie à l'ordinateur, posée au prochain A sur une case libre
let pendingRoom = false // la décoration en attente va dans la chambre

const defsOf = (s: DecorState): Map<number, DecorDef> => new Map(s.catalog.map((d) => [d.id, d]))
const draw = (d: DecorDef, x: number, y: number, deps: SbPcDeps): void => {
  if (d.perm === PERM.sprite) return // poupées et coussins : objets, dessinés à part (spotsOf)
  for (const c of cellsOf(d, x, y)) deps.setMetatile(c.x, c.y, c.tile, d.perm !== PERM.passFloor)
}
// Poupées et coussins d'une liste de décorations posées
const spotsOf = (placed: PlacedDeco[], defs: Map<number, DecorDef>): DecorSpriteSpot[] =>
  placed.flatMap((p) => {
    const gfx = defs.get(p.id)?.gfx
    return gfx === undefined ? [] : [{ x: p.x, y: p.y, gfx }]
  })

// À l'arrivée dans la base : les décorations posées sont redessinées
// (chez un ami : `placed` = les siennes)
export async function sbDrawAll(deps: SbPcDeps, placed?: PlacedDeco[]): Promise<void> {
  pending = null
  const s = await sbDecorState()
  const defs = defsOf(s)
  setMatSounds(s.catalog, deps.grid()?.tileBehavior)
  const list = placed ?? s.placed
  // tapis et bureaux d'abord (les objets se posent dessus), puis les poupées et coussins
  for (const p of list) {
    const d = defs.get(p.id)
    if (d) draw(d, p.x, p.y, deps)
  }
  setDecorSpriteSpots(spotsOf(list, defs))
}

function gridView(g: SbGrid): GridView {
  return {
    width: g.width,
    height: g.height,
    behavior: (x, y) => (g.attr?.[y * g.width + x] ?? 0) & 0x1ff,
    walkable: (x, y) => g.coll[y * g.width + x] === 0,
    exit: g.exit ?? { x: -9, y: -9 },
    tileBehavior: g.tileBehavior
  }
}

async function chooseToPlace(ui: SbUi, room = false): Promise<void> {
  const s = await sbDecorState()
  const owned = s.catalog.filter((d) => (!room || d.perm === PERM.sprite) && (s.inv[d.id] ?? 0) - placedIn(s, d.id) > 0)
  if (owned.length === 0) return ui.say(tr('Tu n\'as aucune décoration à poser.', 'You have no decoration to put out.'))
  const pick = await ui.menu([...owned.map((d) => `${d.name} x${(s.inv[d.id] ?? 0) - placedIn(s, d.id)}`), tr('Retour', 'Back')])
  if (pick < 0 || pick >= owned.length) return
  pending = owned[pick]
  pendingRoom = room
  await ui.say(tr(`Fais face à la case voulue (${pending.name}) et appuie sur A. Pour retirer une décoration, appuie sur A devant elle.`, `Face the spot you want (${pending.name}) and press A. To take one away, press A in front of it.`))
}

// Ordinateur de la base
export async function sbPcMenu(deps: SbPcDeps, ui: SbUi): Promise<void> {
  await ui.say(tr('Que veux-tu faire ?', 'What would you like to do?'))
  const pick = await ui.menu([tr('Décorations', 'Decorations'), tr('Déménager', 'Pack up'), tr('Quitter', 'Exit')])
  if (pick === 0) {
    const sub = await ui.menu([tr('Poser', 'Put out'), tr('Retirer (face à la décoration, A)', 'Take away (face it, press A)'), tr('Retour', 'Back')])
    if (sub === 0) await chooseToPlace(ui)
    else if (sub === 1) await ui.say(tr('Appuie sur A devant une décoration pour la retirer.', 'Press A in front of a decoration to take it away.'))
  } else if (pick === 1) {
    await ui.say(tr('Toutes les décorations seront rendues à ton inventaire.', 'All decorations will go back to your inventory.'))
    if (await ui.yesNo()) await deps.moveOut()
  }
}

// A devant une case de la base : pose en attente, ou retrait d'une décoration posée. Vrai si traité.
export async function sbDecoClick(x: number, y: number, deps: SbPcDeps, ui: SbUi, room?: RoomRef): Promise<boolean> {
  const g = deps.grid()
  if (!g) return false
  const s = await sbDecorState()
  const defs = defsOf(s)
  if (pending && pendingRoom !== !!room) pending = null // choisie pour l'autre endroit : oubliée
  const mine = room ? (sameRoom(s, room) ? (s.room ?? []) : []) : s.placed
  if (pending) {
    const d = pending
    pending = null
    if (!canPlace(d, x, y, gridView(g), mine, defs)) {
      await ui.say(tr('On ne peut pas poser ça ici.', 'It can\'t be placed here.'))
      return true
    }
    const done = room ? await api(SB_API.roomPut, d.id | (room.group << 8) | (room.index << 16), x | (y << 16)) : await api(SB_API.put, d.id, x | (y << 16))
    if ((done?.result ?? 0) === 1) {
      draw(d, x, y, deps)
      if (d.gfx !== undefined) setDecorSpriteSpots([...decorSpriteSpots(), { x, y, gfx: d.gfx }])
    }
    return true
  }
  const hit = decorAt(mine, defs, x, y)
  if (!hit) return false
  const d = defs.get(hit.id)
  if (!d) return false
  await ui.say(tr(`Retirer ${d.name} ?`, `Take ${d.name} away?`))
  if (!(await ui.yesNo())) return true
  // b = y | numéro << 16 : un tapis et la poupée posée dessus partagent la même case d'ancre
  if (((await api(room ? SB_API.roomTake : SB_API.take, hit.x, hit.y | (hit.id << 16)))?.result ?? 0) > 0) {
    if (d.perm === PERM.sprite) setDecorSpriteSpots(decorSpriteSpots().filter((k) => !(k.x === hit.x && k.y === hit.y)))
    else
      for (const c of cellsOf(d, hit.x, hit.y)) {
        const i = c.y * g.width + c.x
        if (g.blocks?.[i] !== undefined) deps.setMetatile(c.x, c.y, g.blocks[i] & 0x3ff, g.coll[i] === 1)
      }
  }
  return true
}

// Boutique de décorations (marchands de Poivressel, fleuriste de Nénucrique...) : la liste est dans la ROM
export async function sbDecorMart(list: number, ui: SbUi): Promise<void> {
  const ids = JSON.parse((await api(SB_API.stock, list))?.str?.[0] ?? '[]') as number[]
  const s = await sbDecorState()
  const items = ids.map((id) => s.catalog.find((d) => d.id === id)).filter((d): d is DecorDef => !!d)
  for (;;) {
    const pick = await ui.menu([...items.map((d) => `${d.name}  ${d.price}`), tr('Annuler', 'Cancel')])
    if (pick < 0 || pick >= items.length) return
    await ui.say(tr(`${items[pick].name} : ${items[pick].price} ?`, `${items[pick].name}: ${items[pick].price}?`))
    if (!(await ui.yesNo())) continue
    const r = (await api(SB_API.buy, items[pick].id))?.result ?? 0
    await ui.say(r === 1 ? tr('Merci ! Retrouve-la dans l\'ordinateur de ta base.', 'Thank you! You can find it on your base computer.') : r === 2 ? tr('Tu en as déjà trop.', 'You already have too many.') : tr('Tu n\'as pas assez d\'argent.', 'You don\'t have enough money.'))
  }
}

// Ordinateur de la chambre (Bourg-en-Vol) : poupées et coussins posés sur les tapis et la table, comme dans le jeu.
// Retour : faux = rien à faire (le stock d'objets s'ouvre ensuite).
export async function sbRoomMenu(ui: SbUi): Promise<'decorations' | 'items' | 'none'> {
  const pick = await ui.menu([tr('Objets', 'Items'), tr('Décorations', 'Decorations'), tr('Quitter', 'Exit')])
  if (pick === 0) return 'items'
  if (pick !== 1) return 'none'
  const sub = await ui.menu([tr('Poser', 'Put out'), tr('Retirer (face à la décoration, A)', 'Take away (face it, press A)'), tr('Retour', 'Back')])
  if (sub === 0) await chooseToPlace(ui, true)
  else if (sub === 1) await ui.say(tr('Appuie sur A devant une décoration pour la retirer.', 'Press A in front of a decoration to take it away.'))
  return 'decorations'
}

// À l'arrivée dans une pièce : les poupées et coussins de la chambre, si c'est celle-ci.
export async function sbRoomDraw(here: RoomRef): Promise<void> {
  pending = null
  const s = await sbDecorState()
  if (!sameRoom(s, here)) return
  setDecorSpriteSpots(spotsOf(s.room ?? [], defsOf(s)))
}
