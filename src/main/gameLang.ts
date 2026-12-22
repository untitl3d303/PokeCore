import { app } from 'electron'
import { mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { normalizeLangSetting, resolveLang, type Lang, type LangSetting, type LangState } from '@shared/lang'
import { setTrLang } from '@shared/lang/tr'
import { BATTLE_MSG, type BattleMsg } from '@shared/lang/battleMsg'
import { getActiveRegion, getPlayRegion, listRoms } from './romStore'

// Réglage « Langue du jeu » (lang.json) et langue en cours, recalculée au démarrage, au changement de réglage et de ROM.
const file = (): string => join(app.getPath('userData'), 'lang.json')

let setting: LangSetting = 'auto'
let current: Lang = 'fr'

function loadSetting(): LangSetting {
  try {
    return normalizeLangSetting(JSON.parse(readFileSync(file(), 'utf-8')).lang)
  } catch {
    return 'auto'
  }
}

export function lang(): Lang {
  return current
}

// Messages de combat dans la langue en cours.
export function msg(): BattleMsg {
  return BATTLE_MSG[current]
}

export async function refreshLang(): Promise<LangState> {
  setting = loadSetting()
  let code: string | undefined
  try {
    const roms = await listRoms() // ROM de la partie active, sinon n'importe laquelle
    // à Sinnoh, la langue est celle de la ROM Platine (ses textes) ; sans ROM GBA, elle sert aussi hors partie
    code = ((getPlayRegion() === 'sinnoh' ? roms.sinnoh : undefined) ?? roms[getActiveRegion()] ?? roms.kanto ?? roms.hoenn ?? roms.sinnoh)?.gameCode
  } catch {
    code = undefined
  }
  current = resolveLang(setting, code)
  setTrLang(current)
  return { setting, lang: current }
}

export async function setLangSetting(v: unknown): Promise<LangState> {
  try {
    mkdirSync(app.getPath('userData'), { recursive: true })
    writeFileSync(file(), JSON.stringify({ lang: normalizeLangSetting(v) }), 'utf-8')
  } catch {
    // non sauvegardé : la langue reste celle d'avant
  }
  return refreshLang()
}
