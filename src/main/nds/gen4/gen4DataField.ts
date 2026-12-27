// Textes de terrain de Platine aux formats lus dans la ROM GBA : pêche, infirmière et PC, pension, baies.
import type { BerryTexts } from '@shared/berryTree'
import { itemToDs } from '@shared/sinnohItems'
import type { DaycareTexts } from '@shared/daycare'
import type { FishTexts } from '@shared/fishing'
import type { NurseTexts } from '@shared/nurse'
import { dsWord } from '../dsLang'
import { isHgss } from '../hgss/hgssRom'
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

// rangs des répliques : banque commune (pêche, PC, Oeuf) et banque de la pension (entente)
const PLATINUM_LINES = { hooked: 57, nibble: 54, away: 55, early: 56, pcBoot: 32, hatch: 77, compat: 11 }
const HGSS_LINES = { hooked: 52, nibble: 49, away: 50, early: 51, pcBoot: 33, hatch: 63, compat: 17 }

export function gen4FieldTexts(rom: NdsRom): Gen4FieldTexts {
  const banks = rom.narc(TEXT_ARCHIVE).map(readGen4Text)
  const find = (what: string, ok: (t: string[]) => boolean): string[] => {
    const hit = banks.find(ok)
    if (!hit) throw new Error(`banque de texte introuvable : ${what}`)
    return hit
  }
  const w = dsWord(rom)
  const hello = w(/^Bonjour! Bienvenue/, /^Hello, and welcome to/)
  const hooked = w(/mordu/, /Landed a/)
  const along = w(/très bien s’entendre/, /to get along very well/)
  const daycare = w(/Pension/, /Day-Care/)
  // HeartGold : mêmes phrases, à d'autres rangs de ses deux banques
  const at = isHgss(rom) ? HGSS_LINES : PLATINUM_LINES
  const common = find('textes communs', (t) => t.length > 80 && hello.test(t[0] ?? '') && hooked.test(t[at.hooked] ?? ''))
  const care = find('pension', (t) => along.test(t[at.compat] ?? '') && daycare.test(t[0] ?? ''))
  const line = (i: number): string => gen4Template(common[i], { '103:0': '{PLAYER}', '100:0': '{STR1}' })
  const names = readGen4Items(rom).names
  return {
    fish: { hooked: line(at.hooked), nibble: line(at.nibble), away: line(at.away), early: line(at.early) },
    nurse: { greeting: line(0), taking: line(1), done: line(2), bye: line(3), pcBoot: line(at.pcBoot) },
    daycare: { compat: care.slice(at.compat, at.compat + 4), hatch: line(at.hatch), nick: line(at.hatch + 1) },
    berries: {
      names: Array.from({ length: BERRIES }, (_, i) => names[itemToDs(FIRST_BERRY + i)].replace(w(/^Baie /, / Berry$/), '')),
      one: w('Baie', 'Berry'),
      many: w('Baies', 'Berries'),
      wordFirst: w(true, false)
    }
  }
}
