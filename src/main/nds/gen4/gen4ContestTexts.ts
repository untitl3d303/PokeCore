// Messages de l'épreuve des capacités, lus dans la ROM de Platine. Les banques se reconnaissent à leur forme
// (nombre de phrases et trous attendus).
import type { NdsRom } from '../ndsRom'
import { TEXT_ARCHIVE } from './gen4Names'
import { readGen4Text } from './gen4Text'

export interface ContestTexts { acting: string[]; effects: string[]; dance: string[] }

export function contestTexts(rom: NdsRom): ContestTexts {
  const banks = rom.narc(TEXT_ARCHIVE).map(readGen4Text)
  const acting = banks.find((t) => t.length === 73 && t[3].includes('{106:2') && t[25].includes('{132:0') && t[9].includes('{103:0'))
  const effects = banks.find((t) => t.length === 34 && t[8].includes('{106:1') && t[13].includes('{132:0'))
  // danse : 0-4 boutons, 5-7 notes, 8 annonce, 9 meneur, 10 suiveur, 18 résultat
  const dance = banks.find((t) => t.length === 21 && t[9].includes('{132:0') && t[18].includes('{103:0'))
  return { acting: acting ?? [], effects: effects ?? [], dance: dance ?? [] }
}

export interface Holes {
  mon?: string[] // {101:n}
  judge?: string[] // {103:n}
  move?: string[] // {106:n}
  num?: (number | string)[] // {132:n}
}

/** Remplit les trous et découpe en pages de deux lignes (\r : page neuve ; \f : la fenêtre remonte d'une ligne). */
export function fillPages(text: string | undefined, h: Holes = {}): string[] {
  const pick = (list: (number | string)[] | undefined, n: string): string => String(list?.[Number(n)] ?? list?.[0] ?? '')
  const filled = (text ?? '')
    .replace(/\{101:([0-9a-f]),[^}]*\}/g, (_m, n) => pick(h.mon, n))
    .replace(/\{103:([0-9a-f]),[^}]*\}/g, (_m, n) => pick(h.judge, n))
    .replace(/\{106:([0-9a-f]),[^}]*\}/g, (_m, n) => pick(h.move, n))
    .replace(/\{132:([0-9a-f]),[^}]*\}/g, (_m, n) => pick(h.num, n))
    .replace(/\{\?1a4\}/g, '°')
    .replace(/\{[^}]*\}/g, '')
  return filled.split('\r').flatMap((block) => {
    const pages: string[] = []
    let last = ''
    for (const [i, part] of block.split('\f').entries()) {
      const page = (i ? `${last}\n${part}` : part).trim()
      if (part.trim()) pages.push(page)
      last = page.split('\n').pop() ?? ''
    }
    return pages
  })
}
