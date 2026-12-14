// Réglage des dialogues : délai par lettre (ms). Les anciennes couleurs/thèmes enregistrés sont ignorés (step 443).
export interface DialogStyle {
  speed: number
}

export const DEFAULT_STYLE: DialogStyle = { speed: 30 }

const STORAGE_KEY = 'pokecoop-dialog-style'

function isStyle(v: unknown): v is DialogStyle {
  return typeof v === 'object' && v !== null && typeof (v as Record<string, unknown>).speed === 'number'
}

function load(): DialogStyle {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const p: unknown = JSON.parse(raw)
      if (isStyle(p)) return { speed: p.speed }
    }
  } catch {
    // réglages illisibles : on garde ceux par défaut
  }
  return DEFAULT_STYLE
}

let current: DialogStyle = load()
const listeners = new Set<() => void>()

export function getDialogStyle(): DialogStyle {
  return current
}

export function subscribeStyle(l: () => void): () => void {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export function saveDialogStyle(s: DialogStyle): void {
  current = s
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s))
  } catch {
    // stockage indisponible : les réglages restent valables jusqu'à la fermeture
  }
  listeners.forEach((l) => l())
}