import { readFile } from 'fs/promises'
import { join } from 'path'
import { Dex } from '@pkmn/dex'
import type { BattleView } from '@shared/battle'
import type { GameNames } from '@shared/names'
import { cacheDirFor } from './mapCache'
import { cacheGen } from './cacheGen'
import { activeRom } from './romStore'
import { dsKey, dsNames } from './nds/dsStore'
import { withDsNames } from './nds/dsMerge'
import { setRomWords, withWords } from '@shared/lang/words'
import { berryTextsOf } from './berryTexts'
import { normalizePockets } from './gbaNames'

let loaded: { key: string; names: GameNames } | null = null

export async function loadGameNames(): Promise<GameNames | null> {
  const rom = await activeRom()
  if (!rom) return null
  const key = `${rom.sha1}:${await dsKey()}:${cacheGen()}`
  if (loaded?.key === key) return loaded.names
  try {
    const names = withDsNames(JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'names.json'), 'utf-8')) as GameNames, await dsNames())
    if (names.itemPockets) names.itemPockets = normalizePockets(names.itemPockets) // caches faits avant la correction : sans effet si déjà ramené
    names.berryTexts = await berryTextsOf()
    loaded = { key, names }
    setRomWords({ ...names.words, ball: names.items?.[4] }) // objet 4 = première Ball du jeu
    if (names.items) names.items = names.items.map((n) => withWords(n)) // jetons de mots du jeu dans les noms (Coffret à blocs)
    return names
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