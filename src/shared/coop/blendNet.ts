// Mixeur à baies entre amis (Émeraude) : chacun choisit sa baie, l'un d'eux lance, puis chacun envoie ses gestes (parfait, bien, raté).
// Chaque ordinateur fait tourner le même mixeur ; seule MA baie est dépensée chez moi. Messages vérifiés ici.
import { FIRST_BERRY_ITEM, LAST_BERRY_ITEM } from '../berryTree'
import type { Score } from '../blenderAi'

export const MAX_BLENDERS = 4

export interface BlendSeat {
  name: string
  item: number // objet de la baie
}
export type BlendMsg =
  | { type: 'blend'; k: 'join'; item: number; reply?: boolean } // je suis prêt avec cette baie
  | { type: 'blend'; k: 'leave' }
  | { type: 'blend'; k: 'go'; seats: BlendSeat[] } // on commence, avec ces joueurs
  | { type: 'blend'; k: 'hit'; s: Score }

const isItem = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= FIRST_BERRY_ITEM && v <= LAST_BERRY_ITEM

export function cleanBlendMsg(raw: unknown): BlendMsg | null {
  if (!raw || typeof raw !== 'object') return null
  const m = raw as Record<string, unknown>
  if (m.type !== 'blend') return null
  if (m.k === 'leave') return { type: 'blend', k: 'leave' }
  if (m.k === 'join') return isItem(m.item) ? { type: 'blend', k: 'join', item: m.item, ...(m.reply === true ? { reply: true } : {}) } : null
  if (m.k === 'hit') return m.s === 'best' || m.s === 'good' || m.s === 'miss' ? { type: 'blend', k: 'hit', s: m.s } : null
  if (m.k !== 'go' || !Array.isArray(m.seats) || m.seats.length < 2 || m.seats.length > MAX_BLENDERS) return null
  const seats = (m.seats as unknown[]).flatMap((x) => {
    const s = x as Partial<BlendSeat> | null
    return s && typeof s.name === 'string' && s.name.length <= 32 && isItem(s.item) ? [{ name: s.name, item: s.item }] : []
  })
  return seats.length === m.seats.length && new Set(seats.map((s) => s.name)).size === seats.length ? { type: 'blend', k: 'go', seats } : null
}

// Joueurs prêts, moi compris, dans le même ordre chez tout le monde ; le premier lance la machine.
export function blendSeats(me: string, item: number, ready: Record<string, number>): BlendSeat[] {
  return [{ name: me, item }, ...Object.entries(ready).map(([name, it]) => ({ name, item: it }))]
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .slice(0, MAX_BLENDERS)
}

// Les adversaires vus de ma place (moi d'abord), ou null si cette partie n'est pas pour moi.
export function blendRivals(me: string, item: number, seats: BlendSeat[]): BlendSeat[] | null {
  return seats.some((s) => s.name === me && s.item === item) ? seats.filter((s) => s.name !== me) : null
}
