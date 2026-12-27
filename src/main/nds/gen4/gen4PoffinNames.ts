// Noms des 29 sortes de Poffins, lus dans les textes de la ROM : la banque se reconnaît à sa forme.
import { POFFIN_TYPES } from '../../../shared/sinnohPoffin'
import type { NdsRom } from '../ndsRom'
import { TEXT_ARCHIVE } from './gen4Names'
import { readGen4Text } from './gen4Text'

const cache = new WeakMap<NdsRom, string[]>()

// 29 noms différents, dont les 25 des saveurs (au moins) commencent (ou finissent, en anglais) par le même mot.
const looksRight = (t: string[]): boolean => {
  if (t.length !== POFFIN_TYPES || new Set(t).size !== POFFIN_TYPES) return false
  const words = t[0].split(' ')
  const first = words[0]
  const last = words[words.length - 1]
  return (first.length > 2 && t.filter((s) => s.startsWith(first + ' ')).length >= 25) || (last === 'Poffin' && t.filter((s) => s.endsWith(' ' + last)).length >= 25)
}

/** Indice = type du Poffin. */
export function poffinNames(rom: NdsRom): string[] {
  let names = cache.get(rom)
  if (!names) {
    names = rom.narc(TEXT_ARCHIVE).map(readGen4Text).find(looksRight)
    if (!names) throw new Error('noms des Poffins introuvables')
    cache.set(rom, names)
  }
  return names
}
