import { tr } from '@shared/lang/tr'
export interface DialogStyle {
  theme: string
  bg: string
  border: string
  text: string
  fontSize: number
  speed: number
}

export const THEMES: Record<string, { readonly name: string; bg: string; border: string; text: string }> = {
  rougefeu: { get name() { return tr('Rouge Feu', 'Fire Red') }, bg: '#f8f8f8', border: '#d84830', text: '#383838' },
  emeraude: { get name() { return tr('Émeraude', 'Emerald') }, bg: '#f4f8f0', border: '#38a060', text: '#303830' },
  classique: { get name() { return tr('Classique', 'Classic') }, bg: '#f0f0e8', border: '#4868a0', text: '#303030' },
  nuit: { get name() { return tr('Nuit', 'Night') }, bg: '#1c2433', border: '#8ab4f8', text: '#f1f5f9' }
}

export const DEFAULT_STYLE: DialogStyle = {
  theme: 'rougefeu',
  bg: '#f8f8f8',
  border: '#d84830',
  text: '#383838',
  fontSize: 22,
  speed: 30
}

const STORAGE_KEY = 'pokecoop-dialog-style'

function isStyle(v: unknown): v is DialogStyle {
  if (typeof v !== 'object' || v === null) return false
  const s = v as Record<string, unknown>
  return (
    typeof s.theme === 'string' &&
    typeof s.bg === 'string' &&
    typeof s.border === 'string' &&
    typeof s.text === 'string' &&
    typeof s.fontSize === 'number' &&
    typeof s.speed === 'number'
  )
}

function load(): DialogStyle {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const p: unknown = JSON.parse(raw)
      if (isStyle(p)) return p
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