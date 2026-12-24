// Applis de la montre sur les créatures : amitié, pension, historique, affinités. Code pur.
import { blit, type Img } from './dsImg'
import type { WatchArt, WatchBox, WatchSprite, WatchState } from './sinnohWatchArt'

const put = (dst: Img, s: WatchSprite, x: number, y: number): void => void blit(dst, s.img, x + s.x, y + s.y)
const icon = (dst: Img, s: WatchState, dex: number, x: number, y: number): void => {
  const img = s.icon(dex)
  if (img) blit(dst, img, x - 16, y - 16)
}

// ---- amitié ----
export interface Touch { x: number; y: number }
const HOMES = [[48, 44], [176, 44], [48, 92], [176, 92], [48, 140], [176, 140]]
/** 0 à 6, les paliers de la montre. */
const tier = (friendship: number): number => [1, 35, 70, 150, 200, 255].filter((n) => friendship >= n).length
/** Coeurs (1 à 3) si la créature aime bien, négatif si elle se méfie, 0 entre les deux. */
export const feeling = (friendship: number): number => {
  const t = tier(friendship)
  return t >= 4 ? t - 3 : t <= 2 ? t - 3 : 0
}

/** Places des icônes : après un toucher, les amies viennent vers le doigt, les méfiantes s'en écartent. */
export function friendSpots(s: WatchState, touch: Touch | null): { dex: number; x: number; y: number; feel: number }[] {
  return s.data.party.filter((m) => !m.egg).slice(0, 6).map((m, i) => {
    const [hx, hy] = HOMES[i]
    const feel = feeling(m.friendship)
    let x = hx
    let y = hy
    if (touch && feel) {
      const dx = touch.x - hx
      const dy = touch.y - hy
      const far = Math.max(1, Math.hypot(dx, dy))
      const step = feel > 0 ? Math.min(far - 16, 24 * feel) : 12 * feel
      x = Math.round(Math.min(190, Math.max(34, hx + (dx / far) * step)))
      y = Math.round(Math.min(156, Math.max(36, hy + (dy / far) * step)))
    }
    return { dex: m.dex, x, y, feel }
  })
}

export function drawFriends(dst: Img, art: WatchArt, s: WatchState, touch: Touch | null): void {
  for (const m of friendSpots(s, touch)) {
    if (touch && m.feel < 0) put(dst, art.friend[3], m.x, m.y)
    icon(dst, s, m.dex, m.x, m.y)
    if (touch && m.feel > 0) put(dst, art.friend[m.feel - 1], m.x, Math.max(m.y, 16 - art.friend[m.feel - 1].y))
  }
}

// ---- pension ----
export function drawDaycare(dst: Img, art: WatchArt, s: WatchState): void {
  s.data.daycare.mons.slice(0, 2).forEach((m, i) => {
    icon(dst, s, m.dex, i ? 168 : 56, 128)
    const level = String(Math.min(100, m.level)).padStart(3, ' ')
    for (let k = 0; k < 3; k++) if (level[k] !== ' ') put(dst, art.daycare[Number(level[k])], (i ? 152 : 48) + 16 * k, 40)
    if (m.gender !== 'N') put(dst, art.daycare[m.gender === 'M' ? 10 : 11], i ? 200 : 96, 40)
  })
  if (s.data.daycare.egg) icon(dst, s, 0, 112, 136)
}

// ---- historique ----
export function drawHistory(dst: Img, art: WatchArt, s: WatchState): void {
  blit(dst, art.historyTitle, 16 + ((192 - art.historyTitle.width) >> 1), 16)
  s.data.history.slice(-12).forEach((dex, i) => icon(dst, s, dex, 48 + 40 * (i % 4), 56 + 48 * (i >> 2)))
}

// ---- affinités entre deux membres de l'équipe ----
export interface Affinity { left: number; right: number; checked: boolean } // rangs parmi les non-oeufs
export const AFFINITY_START: Affinity = { left: 0, right: 1, checked: false }
const members = (s: WatchState): number[] => s.data.party.flatMap((m, i) => (m.egg ? [] : [i]))

export function affinityPair(s: WatchState, a: Affinity): { left: number; right: number; level: number } {
  const all = members(s)
  const left = all[a.left % Math.max(1, all.length)] ?? -1
  const right = all.length > 1 ? all[a.right % all.length] : left
  return { left, right, level: a.checked && all.length > 1 ? 3 - (s.data.compat[left]?.[right] ?? 3) : 0 }
}

export function affinityKeys(s: WatchState, a: Affinity): { box: WatchBox; id: 'left' | 'right' | 'check'; next: Affinity }[] {
  const n = members(s).length
  const turn = (from: number, other: number): number => {
    if (n <= 2) return from
    const next = (from + 1) % n
    return next === other % n ? (next + 1) % n : next
  }
  return [
    { id: 'left', box: { x: 24, y: 130, w: 48, h: 34 }, next: { ...a, left: turn(a.left, a.right), checked: false } },
    { id: 'check', box: { x: 92, y: 128, w: 40, h: 40 }, next: { ...a, checked: true } },
    { id: 'right', box: { x: 152, y: 130, w: 48, h: 34 }, next: { ...a, right: turn(a.right, a.left), checked: false } }
  ]
}

export function drawAffinity(dst: Img, art: WatchArt, s: WatchState, a: Affinity): void {
  const p = affinityPair(s, a)
  const { meter, button, left, right } = art.affinity
  put(dst, meter[p.level], 112, 32)
  put(dst, left, 48 + 16 * p.level, 88)
  put(dst, right, 176 - 16 * p.level, 88)
  put(dst, button, 112, 148)
  if (s.data.party[p.left]) icon(dst, s, s.data.party[p.left].dex, 48, 140)
  if (p.right !== p.left && s.data.party[p.right]) icon(dst, s, s.data.party[p.right].dex, 176, 140)
}
