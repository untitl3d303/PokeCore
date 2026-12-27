// Générique de Blanc 2 : le fichier de textes de la ROM qui porte les noms, découpé en rubriques et en pages. Les titres y
// sont en capitales, sans autre marque.
import type { NdsRom } from '../ndsRom'
import { readText } from '../ndsText'
import { SYSTEM_TEXTS } from './unysWords'

export interface CreditsPage { title: string; names: string }
const PER_PAGE = 8
const [MIN_LINES, MAX_LINES] = [200, 500]
const CAPITALS = 0.8 // part de capitales d'un titre (« Wi-Fi SERVER » en est un)
const MARK = /Ken\s+Sugimori/

export function isHeading(line: string): boolean {
  const letters = [...line].filter((c) => c.toLowerCase() !== c.toUpperCase())
  return letters.length > 0 && letters.filter((c) => c === c.toUpperCase()).length / letters.length >= CAPITALS
}

export function creditPages(lines: string[]): CreditsPage[] {
  const pages: CreditsPage[] = []
  let title: string[] = []
  let names: string[] = []
  const push = (): void => {
    if (names.length) pages.push({ title: title.join('\n'), names: names.join('\n') })
    names = []
  }
  for (const raw of lines) {
    const line = raw.replace(/\s+/g, ' ').trim()
    if (!line) continue
    if (isHeading(line)) {
      if (names.length) (push(), (title = []))
      title.push(line)
    } else {
      names.push(line)
      if (names.length === PER_PAGE) push()
    }
  }
  push()
  return pages
}

export function readGen5Credits(rom: NdsRom): CreditsPage[] {
  for (const b of rom.narc(SYSTEM_TEXTS)) {
    const count = b.length < 0x14 ? 0 : b.readUInt16LE(2)
    if (count < MIN_LINES || count > MAX_LINES) continue
    const lines = readText(b)
    if (lines.some((l) => MARK.test(l)) && lines.filter((l) => l.trim()).every((l) => l.length < 60)) return creditPages(lines)
  }
  return []
}
