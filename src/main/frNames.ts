import { readFile } from 'fs/promises'
import { join } from 'path'
import { Dex } from '@pkmn/dex'
import type { BattleView } from '@shared/battle'
import type { GameNames } from '@shared/names'
import { cacheDirFor } from './mapCache'
import { cacheGen } from './cacheGen'
import { activeRom } from './romStore'
import { anyKey, anyNames } from './nds/dsFallback'
import { withDsNames } from './nds/dsMerge'
import { with7Names } from './n3ds/gen7Merge'
import { withAbilities } from './abilityNames'
import { loadBattleTexts } from './battleTextStore'
import { isDsPlay } from './sinnohPlay'
import { setRomWords, withWords } from '@shared/lang/words'
import { berryTextsOf } from './berryTexts'
import { normalizePockets } from './gbaNames'
import { withSinnohItems } from './sinnohItemData'
import { platineNames } from './source/platine'
import { unysNames } from './unysSource'
import { withTmNames } from './tmNames'
import type { RomWords } from '@shared/lang/words'

let loaded: { key: string; names: GameNames; words: RomWords } | null = null

export async function loadGameNames(): Promise<GameNames | null> {
  const names = with7Names(await regionNames())
  return names && withAbilities(names, await loadBattleTexts(), !isDsPlay())
}

async function regionNames(): Promise<GameNames | null> {
  const sinnoh = (await platineNames()) ?? (await unysNames()) // à Sinnoh, tout vient de la ROM Platine ; à Unys, de Blanc 2
  if (sinnoh) return withTmNames(sinnoh)
  const rom = await activeRom()
  if (!rom) return null
  const key = `${rom.sha1}:${await anyKey()}:${cacheGen()}`
  if (loaded?.key === key) {
    setRomWords(loaded.words) // une autre partie a pu poser les siens
    return withTmNames(loaded.names)
  }
  try {
    const names = withDsNames(JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'names.json'), 'utf-8')) as GameNames, await anyNames())
    if (names.itemPockets) names.itemPockets = normalizePockets(names.itemPockets) // caches faits avant la correction : sans effet si déjà ramené
    names.berryTexts = await berryTextsOf()
    const words = { ...names.words, ball: names.items?.[4] } // objet 4 = première Ball du jeu
    setRomWords(words)
    if (names.items) names.items = names.items.map((n) => withWords(n)) // jetons de mots du jeu dans les noms (Coffret à blocs)
    const all = await withSinnohItems(names)
    loaded = { key, names: all, words }
    return await withTmNames(all)
  } catch {
    return null
  }
}

export function speciesName(names: GameNames | null, species: string): string | null {
  if (!names) return null
  const num = Dex.species.get(species).num
  return names.species[num] || null
}

function moveLabel(names: GameNames, english: string): string {
  const num = Dex.moves.get(english).num
  return names.moves[num] || english
}

export function frenchView(view: BattleView, names: GameNames | null): BattleView {
  const fr = (move: string): string => (names ? moveLabel(names, move) : move)
  // [[Attaque]] : nom d'attaque Showdown à remplacer par celui de la ROM (battleText.ts, battleExp.ts)
  const romText = (line: string): string => line.replace(/\[\[(.+?)\]\]/g, (_all, move: string) => fr(move))
  const learn = view.learnPrompt
  return {
    ...view,
    moves: view.moves.map((m) => ({ ...m, name: fr(m.name) })),
    learnPrompt: learn ? { ...learn, move: fr(learn.move), known: learn.known.map(fr) } : undefined,
    targetPrompt: view.targetPrompt ? { ...view.targetPrompt, move: fr(view.targetPrompt.move) } : undefined,
    events: view.events.map((e) => ({ ...e, text: e.text ? romText(e.text) : e.text })),
    log: view.log.map(romText)
  }
}