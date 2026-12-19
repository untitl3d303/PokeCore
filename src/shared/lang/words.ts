// Mots du jeu lus dans la ROM du joueur (menu Start, nom de la première Ball) : le code ne les écrit jamais.
// Les textes de l'appli contiennent des jetons remplacés à l'affichage :
// {#Mon} / {#MON} (nom des monstres), {#Dex} / {#DEX} (encyclopédie), {#Ball} / {#BALL} (Ball de base). Le # évite {MON} des textes ROM.
// Majuscules « à la GBA » : tout en capitales sauf le é (comme dans le jeu).
import { trLang } from './tr'

export interface RomWords {
  mon?: string // forme titre, ex. lue dans le menu Start
  dex?: string
  ball?: string
}

const FALLBACK = {
  fr: { Mon: 'Monstre', Dex: 'Dex', Ball: 'Ball' },
  en: { Mon: 'Monster', Dex: 'Dex', Ball: 'Ball' },
}

let words: RomWords = {}

export function setRomWords(w: RomWords | null | undefined): void {
  words = { ...(w ?? {}) }
}

export function getRomWords(): RomWords {
  return words
}

const gbaUpper = (s: string): string => s.toUpperCase().replace(/É/g, 'é')

function title(k: 'Mon' | 'Dex' | 'Ball' | 'Block'): string {
  if (k === 'Block') return words.mon ? words.mon.slice(0, 4) + (trLang() === 'en' ? 'block' : 'bloc') : 'Block' // début du mot des monstres + bloc / block
  const v = k === 'Mon' ? words.mon : k === 'Dex' ? words.dex : words.ball
  return v || FALLBACK[trLang() === 'en' ? 'en' : 'fr'][k]
}

export function word(token: 'Mon' | 'MON' | 'Dex' | 'DEX' | 'Ball' | 'BALL' | 'Block' | 'BLOCK'): string {
  const k = (token[0] + token.slice(1).toLowerCase()) as 'Mon' | 'Dex' | 'Ball' | 'Block'
  return token === k ? title(k) : gbaUpper(title(k))
}

const TOKEN = /{#(Mon|MON|Dex|DEX|Ball|BALL|Block|BLOCK)}/g

export function withWords(s: string): string {
  return s.includes("{#") ? s.replace(TOKEN, (_, t) => word(t)) : s
}

// Table de messages (textes et fonctions qui rendent du texte) avec jetons remplacés à chaque lecture.
export function wordsDeep<T extends object>(obj: T): T {
  return new Proxy(obj, {
    get(target, key, recv) {
      const v = Reflect.get(target, key, recv) as unknown
      if (typeof v === 'string') return withWords(v)
      if (Array.isArray(v)) return v.map((x) => (typeof x === 'string' ? withWords(x) : x && typeof x === 'object' ? wordsDeep(x) : x))
      if (typeof v === 'function') {
        return (...args: unknown[]) => {
          const out = (v as (...a: unknown[]) => unknown).apply(target, args)
          return typeof out === 'string' ? withWords(out) : out
        }
      }
      if (v && typeof v === 'object') return wordsDeep(v as object)
      return v
    },
  })
}
