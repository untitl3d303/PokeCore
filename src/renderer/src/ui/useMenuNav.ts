import { useEffect, useRef, type RefObject } from 'react'
import type { Direction } from '@shared/maps'
import { isTextField, navAction, pickSpatial, type NavAction } from './spatialNav'

// Navigation au clavier des menus HTML (launcher, salon, réglages...).
// Flèches / WASD = passer au bouton voisin ; Entrée / Espace / Z = cliquer ; Échap / Retour arrière / X / B = onBack.
// Plusieurs menus peuvent être ouverts : seul celui du dessus (priorité la plus haute, puis le plus récent) reçoit les touches.

export interface MenuNavOptions {
  enabled?: boolean
  priority?: number // fenêtre au-dessus d'un écran : priorité plus haute
  onBack?: () => void
  // Gestion propre à l'écran, appelée avant la navigation ; true = touche prise.
  onKey?: (e: KeyboardEvent, action: NavAction | null) => boolean
  // Restreint les boutons atteignables.
  filter?: (el: HTMLElement) => boolean
  // Rien dans cette direction (bord du menu).
  onEdge?: (dir: Direction) => void
}

const SELECTOR = 'button:not([disabled]), a[href], input[type=checkbox]:not([disabled]), input[type=radio]:not([disabled]), [data-nav]'

interface Layer {
  id: number
  root: RefObject<HTMLElement | null>
  opts: RefObject<MenuNavOptions>
  last: HTMLElement | null
}

const layers: Layer[] = []
let nextId = 1
let installed = false

function candidates(layer: Layer): HTMLElement[] {
  const root = layer.root.current
  if (!root) return []
  const f = layer.opts.current.filter
  return Array.from(root.querySelectorAll<HTMLElement>(SELECTOR)).filter((el) => {
    if (el.closest('[data-nav-skip]')) return false
    if (el.getClientRects().length === 0) return false // caché
    return !f || f(el)
  })
}

function focusEl(layer: Layer, el: HTMLElement): void {
  el.focus({ preventScroll: true })
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  layer.last = el
}

// Point de départ quand rien n'a le focus : le dernier bouton visité, sinon l'élément choisi, sinon le premier.
function defaultEl(layer: Layer, list: HTMLElement[]): HTMLElement | undefined {
  if (layer.last && list.includes(layer.last)) return layer.last
  return (
    list.find((el) => el.hasAttribute('data-nav-default')) ??
    list.find((el) => el.getAttribute('aria-pressed') === 'true' || el.getAttribute('aria-selected') === 'true') ??
    list[0]
  )
}

function topLayer(): Layer | undefined {
  let best: Layer | undefined
  for (const l of layers) {
    const p = l.opts.current.priority ?? 0
    if (!best || p > (best.opts.current.priority ?? 0) || (p === (best.opts.current.priority ?? 0) && l.id > best.id)) best = l
  }
  return best
}

function handle(e: KeyboardEvent): void {
  if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return
  const layer = topLayer()
  const root = layer?.root.current
  if (!layer || !root) return
  const active = document.activeElement as HTMLElement | null
  // Dans un champ texte : on laisse taper ; Échap sort juste du champ.
  // (une liste marquée data-nav reste un bouton du menu : son écran la change avec onKey)
  if (isTextField(active) && !active?.matches('select[data-nav]')) {
    if (e.key === 'Escape' && active && root.contains(active)) {
      e.preventDefault()
      active.blur()
    }
    return
  }
  const opts = layer.opts.current
  const action = navAction(e)
  if (opts.onKey?.(e, action)) {
    e.preventDefault()
    return
  }
  if (!action) return
  if (action === 'back') {
    if (!opts.onBack) return
    e.preventDefault()
    if (!e.repeat) opts.onBack()
    return
  }
  const list = candidates(layer)
  const inside = active && list.includes(active) ? active : null
  if (action === 'confirm') {
    e.preventDefault()
    if (e.repeat) return
    if (inside) inside.click()
    else {
      const d = defaultEl(layer, list)
      if (d) focusEl(layer, d)
    }
    return
  }
  e.preventDefault()
  if (!inside) {
    const d = defaultEl(layer, list)
    if (d) focusEl(layer, d)
    return
  }
  const others = list.filter((el) => el !== inside)
  const i = pickSpatial(inside.getBoundingClientRect(), others.map((el) => el.getBoundingClientRect()), action)
  if (i >= 0) focusEl(layer, others[i])
  else opts.onEdge?.(action)
}

export function useMenuNav(root: RefObject<HTMLElement | null>, options: MenuNavOptions = {}): void {
  const opts = useRef(options)
  opts.current = options
  const enabled = options.enabled ?? true
  useEffect(() => {
    if (!enabled) return
    if (!installed) {
      window.addEventListener('keydown', handle)
      installed = true
    }
    const layer: Layer = { id: nextId++, root, opts, last: null }
    layers.push(layer)
    return () => {
      layers.splice(layers.indexOf(layer), 1)
    }
  }, [enabled, root])
}

