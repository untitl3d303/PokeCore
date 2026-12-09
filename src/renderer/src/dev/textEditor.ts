import { applyOverride, loadOverrides, OVERRIDES_KEY, saveOverrides, setOverride, type TextOverrides } from './textOverrides'
import { tr } from '@shared/lang/tr'

// Outil de dev : F8 = mode « textes ». Un clic sur n'importe quel texte d'un menu ouvre une petite boîte pour le changer.
// Le changement s'applique partout où ce texte exact apparaît, tout de suite et aux prochains lancements.
// Ne touche que les menus HTML (pas les textes dessinés par Phaser ni les images de la ROM).

let map: TextOverrides = {}
const originals = new WeakMap<Text, string>() // texte écrit par React
const applied = new WeakMap<Text, string>() // texte que l'on a mis à la place
let editing = false
let banner: HTMLDivElement | null = null
let hover: HTMLDivElement | null = null
let box: HTMLDivElement | null = null

function ours(n: Node | null): boolean {
  for (let e = n instanceof Element ? n : n?.parentElement ?? null; e; e = e.parentElement) if (e.hasAttribute('data-text-editor')) return true
  return false
}

function fix(t: Text): void {
  if (ours(t)) return
  const cur = t.data
  if (applied.get(t) !== cur) originals.set(t, cur) // nouveau texte venu de React
  const orig = originals.get(t) ?? cur
  const want = applyOverride(orig, map)
  applied.set(t, want)
  if (want !== cur) t.data = want
}

function fixTree(root: Node): void {
  if (root instanceof Text) return fix(root)
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let n = w.nextNode(); n; n = w.nextNode()) fix(n as Text)
}

function reapplyAll(): void {
  map = loadOverrides()
  fixTree(document.body)
}

function el(tag: string, css: string, text = ''): HTMLElement {
  const e = document.createElement(tag)
  e.setAttribute('data-text-editor', '')
  e.style.cssText = css
  e.textContent = text
  return e
}

function closeBox(): void {
  box?.remove()
  box = null
}

function openBox(t: Text, x: number, y: number): void {
  closeBox()
  const orig = (originals.get(t) ?? t.data).trim()
  const b = el('div', `position:fixed;z-index:2147483647;left:${Math.min(x, innerWidth - 340)}px;top:${Math.min(y + 12, innerHeight - 170)}px;width:320px;padding:10px;border-radius:10px;background:#0f172a;border:2px solid #fbbf24;color:#e2e8f0;font:13px system-ui;box-shadow:0 8px 30px #000a`) as HTMLDivElement
  b.append(el('div', 'color:#94a3b8;font-size:11px;margin-bottom:4px', tr(`Texte d'origine : « ${orig} »`, `Original text: “${orig}”`)))
  const input = el('textarea', 'width:100%;box-sizing:border-box;min-height:48px;padding:4px 6px;border-radius:6px;border:1px solid #475569;background:#1e293b;color:#f8fafc;font:13px system-ui;resize:vertical') as HTMLTextAreaElement
  input.value = map[orig] ?? orig
  const row = el('div', 'display:flex;gap:6px;margin-top:6px')
  const mk = (label: string, bg: string, fn: () => void): void => {
    const btn = el('button', `flex:1;padding:4px;border-radius:6px;border:none;background:${bg};color:#0f172a;font-weight:600;cursor:pointer`, label)
    btn.addEventListener('click', fn)
    row.append(btn)
  }
  const save = (value: string): void => {
    map = setOverride(map, orig, value)
    saveOverrides(map)
    fixTree(document.body)
    closeBox()
  }
  mk(tr('Enregistrer', 'Save'), '#fbbf24', () => save(input.value))
  mk(tr('Origine', 'Original'), '#94a3b8', () => save(orig))
  mk(tr('Annuler', 'Cancel'), '#64748b', closeBox)
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); save(input.value) }
    if (e.key === 'Escape') { e.preventDefault(); closeBox() }
  })
  b.append(input, row)
  document.body.append(b)
  box = b
  input.focus()
  input.select()
}

/** Texte sous la souris : d'abord le caractère pointé, sinon le premier texte non vide de l'élément. */
function textAt(x: number, y: number): Text | null {
  const r = document.caretRangeFromPoint?.(x, y)
  const n = r?.startContainer
  if (n instanceof Text && n.data.trim() && !ours(n)) return n
  const target = document.elementFromPoint(x, y)
  if (!target || ours(target)) return null
  const w = document.createTreeWalker(target, NodeFilter.SHOW_TEXT)
  for (let t = w.nextNode(); t; t = w.nextNode()) if ((t as Text).data.trim()) return t as Text
  return null
}

function setEditing(on: boolean): void {
  editing = on
  closeBox()
  banner?.remove()
  hover?.remove()
  banner = hover = null
  if (!on) return
  banner = el('div', 'position:fixed;z-index:2147483646;top:6px;left:50%;transform:translateX(-50%);padding:4px 12px;border-radius:999px;background:#fbbf24;color:#0f172a;font:600 12px system-ui;pointer-events:none',
    tr('✏️ Mode textes : clic sur un texte pour le changer · F8 pour quitter', '✏️ Text mode: click a text to change it · F8 to quit')) as HTMLDivElement
  hover = el('div', 'position:fixed;z-index:2147483645;pointer-events:none;outline:2px dashed #fbbf24;outline-offset:1px;display:none') as HTMLDivElement
  document.body.append(banner, hover)
}

function onMove(e: MouseEvent): void {
  if (!editing || !hover) return
  const t = textAt(e.clientX, e.clientY)
  const p = t?.parentElement
  if (!p) return void (hover.style.display = 'none')
  const r = p.getBoundingClientRect()
  Object.assign(hover.style, { display: 'block', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` })
}

// En mode textes, les clics ne vont plus au menu (sinon on lancerait la partie en voulant changer « Jouer »).
function swallow(e: Event): void {
  if (!editing || ours(e.target as Node)) return
  e.preventDefault()
  e.stopImmediatePropagation()
  if (e.type !== 'click') return
  const m = e as MouseEvent
  if (box) return closeBox()
  const t = textAt(m.clientX, m.clientY)
  if (t) openBox(t, m.clientX, m.clientY)
}

export function installTextEditor(): void {
  map = loadOverrides()
  // Écouteurs posés avant React : la phase de capture les fait passer en premier.
  window.addEventListener('keydown', (e) => {
    if (e.key === 'F8') {
      e.preventDefault()
      e.stopImmediatePropagation()
      return setEditing(!editing)
    }
    if (ours(e.target as Node)) e.stopImmediatePropagation() // la frappe dans la boîte ne fait pas bouger le jeu
    else if (editing && e.key === 'Escape') { e.stopImmediatePropagation(); box ? closeBox() : setEditing(false) }
  }, true)
  for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick', 'contextmenu']) window.addEventListener(type, swallow, true)
  window.addEventListener('mousemove', onMove, true)
  window.addEventListener('storage', (e) => { if (e.key === OVERRIDES_KEY) reapplyAll() }) // changé depuis le Menu développeur

  const start = (): void => {
    fixTree(document.body)
    new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === 'characterData') fix(m.target as Text)
        else m.addedNodes.forEach(fixTree)
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true })
  }
  if (document.body) start()
  else addEventListener('DOMContentLoaded', start)
}
