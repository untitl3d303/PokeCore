// Textes de terrain de Platine aux formats lus dans la ROM GBA : pêche, infirmière et PC, pension, baies.
import type { BerryTexts } from '@shared/berryTree'
import { itemToDs } from '@shared/sinnohItems'
import type { DaycareTexts } from '@shared/daycare'
import type { FishTexts } from '@shared/fishing'
import type { NurseTexts } from '@shared/nurse'
import type { NdsRom } from '../ndsRom'
import { gen4Template } from './gen4BattleText'
import { readGen4Items } from './gen4Items'
import { TEXT_ARCHIVE } from './gen4Names'
import { readGen4Text } from './gen4Text'

const FIRST_BERRY = 133 // numéro du Sac de la première baie
const BERRIES = 43 // celles de la 3e génération, dans le même ordre

export interface Gen4FieldTexts {
  fish: FishTexts // fishing.json
  nurse: NurseTexts // nurse.json
  daycare: DaycareTexts // daycare.json
  berries: BerryTexts // names.berryTexts
}

export function gen4FieldTexts(rom: NdsRom): Gen4FieldTexts {
  const banks = rom.narc(TEXT_ARCHIVE).map(readGen4Text)
  const find = (what: string, ok: (t: string[]) => boolean): string[] => {
    const hit = banks.find(ok)
    if (!hit) throw new Error(`banque de texte introuvable : ${what}`)
    return hit
  }
  const common = find('textes communs', (t) => t.length > 80 && /^Bonjour! Bienvenue/.test(t[0] ?? '') && /mordu/.test(t[57] ?? ''))
  const care = find('pension', (t) => /très bien s’entendre/.test(t[11] ?? '') && /Pension/.test(t[0] ?? ''))
  const line = (i: number): string => gen4Template(common[i], { '103:0': '{PLAYER}', '100:0': '{STR1}' })
  const names = readGen4Items(rom).names
  return {
    fish: { hooked: line(57), nibble: line(54), away: line(55) },
    nurse: { greeting: line(0), taking: line(1), done: line(2), bye: line(3), pcBoot: line(32) },
    daycare: { compat: care.slice(11, 15), hatch: line(77), nick: line(78) },
    berries: {
      names: Array.from({ length: BERRIES }, (_, i) => names[itemToDs(FIRST_BERRY + i)].replace(/^Baie /, '')),
      one: 'Baie',
      many: 'Baies',
      wordFirst: true
    }
  }
}
