// Bases secrètes : ordinateur de la base (décorer, déménager), pose et retrait des décorations, boutique de décorations.
import { tr } from '@shared/lang/tr'
import { canPlace, cellsOf, decorAt, PERM, type DecorDef, type GridView } from '@shared/decorations'
import { SB_API, type PlacedDeco } from '@shared/secretBase'

export interface SbUi {
  say: (text: string) => Promise<void>
  yesNo: () => Promise<boolean>
  menu: (options: string[]) => Promise<number> // -1 = annulé
}
export interface SbGrid {
  width: number
  height: number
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
}
export async function sbDecorState(): Promise<DecorState> {
  try {
    return JSON.parse((await api(SB_API.deco))?.str?.[0] ?? '') as DecorState
  } catch {
    return { catalog: [], inv: {}, placed: [] }
  }
}

let pending: DecorDef | null = null // décoration choisie à l'ordinateur, posée au prochain A sur une case libre

const defsOf = (s: DecorState): Map<number, DecorDef> => new Map(s.catalog.map((d) => [d.id, d]))
const draw = (d: DecorDef, x: number, y: number, deps: SbPcDeps): void => {
  for (const c of cellsOf(d, x, y)) deps.setMetatile(c.x, c.y, c.tile, d.perm !== PERM.passFloor)
}

// À l'arrivée dans la base : les décorations posées sont redessinées
// (chez un ami : `placed` = les siennes)
export async function sbDrawAll(deps: SbPcDeps, placed?: PlacedDeco[]): Promise<void> {
  pending = null
  const s = await sbDecorState()
  const defs = defsOf(s)
  for (const p of placed ?? s.placed) {
    const d = defs.get(p.id)
    if (d) draw(d, p.x, p.y, deps)
  }
}

function gridView(g: SbGrid): GridView {
  return {
    width: g.width,
    height: g.height,
    behavior: (x, y) => (g.attr?.[y * g.width + x] ?? 0) & 0x1ff,
    walkable: (x, y) => g.coll[y * g.width + x] === 0,
    exit: g.exit ?? { x: -9, y: -9 }
  }
}

async function chooseToPlace(ui: SbUi): Promise<void> {
  const s = await sbDecorState()
  const owned = s.catalog.filter((d) => d.perm !== PERM.sprite && (s.inv[d.id] ?? 0) - s.placed.filter((p) => p.id === d.id).length > 0)
  if (owned.length === 0) return ui.say(tr('Tu n\'as aucune décoration à poser.', 'You have no decoration to put out.'))
  const pick = await ui.menu([...owned.map((d) => `${d.name} x${(s.inv[d.id] ?? 0) - s.placed.filter((p) => p.id === d.id).length}`), tr('Retour', 'Back')])
  if (pick < 0 || pick >= owned.length) return
  pending = owned[pick]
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
export async function sbDecoClick(x: number, y: number, deps: SbPcDeps, ui: SbUi): Promise<boolean> {
  const g = deps.grid()
  if (!g) return false
  const s = await sbDecorState()
  const defs = defsOf(s)
  if (pending) {
    const d = pending
    pending = null
    if (!canPlace(d, x, y, gridView(g), s.placed, defs)) {
      await ui.say(tr('On ne peut pas poser ça ici.', 'It can\'t be placed here.'))
      return true
    }
    if (((await api(SB_API.put, d.id, x | (y << 16)))?.result ?? 0) === 1) draw(d, x, y, deps)
    return true
  }
  const hit = decorAt(s.placed, defs, x, y)
  if (!hit) return false
  const d = defs.get(hit.id)
  if (!d) return false
  await ui.say(tr(`Retirer ${d.name} ?`, `Take ${d.name} away?`))
  if (!(await ui.yesNo())) return true
  if (((await api(SB_API.take, hit.x, hit.y))?.result ?? 0) > 0)
    for (const c of cellsOf(d, hit.x, hit.y)) {
      const i = c.y * g.width + c.x
      if (g.blocks?.[i] !== undefined) deps.setMetatile(c.x, c.y, g.blocks[i] & 0x3ff, g.coll[i] === 1)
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
