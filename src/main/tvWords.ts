// Mots choisis côté processus principal : texte d'un mot (ROM, noms des monstres et des attaques) et construction de
// la liste des groupes débloqués de l'écran de saisie.
import { sysIds } from '@shared/gameProfile'
import type { ChatGroup } from '@shared/easyChat'
import { EC_EMPTY, EC_GROUP_MOVE_1, EC_GROUP_MOVE_2, EC_GROUP_NATIONAL, EC_GROUP_MONS, groupUnlocked } from '@shared/easyChat'
import type { GameNames } from '@shared/names'
import type { SaveData } from '@shared/mon'
import { easyChatWord } from './gbaEasyChat'
import type { ChatRom } from './gbaEasyChatScreen'
import type { Reader } from './gbaMaps'

const MASK = 9
const DEOXYS = 386 // seul monstre du 2e groupe qui doit avoir été vu

export function wordText(r: Reader, chat: ChatRom, names: GameNames | null, w: number): string {
  if (w === EC_EMPTY) return ''
  const v = easyChatWord(r, chat.table, w)
  if (v === null) return ''
  if (typeof v === 'string') return v
  if ('move' in v) return names?.moves[v.move] ?? ''
  return names?.species[names.dexOrder?.[v.species] ?? v.species] ?? ''
}

export function chatGroups(r: Reader, chat: ChatRom, names: GameNames | null, save: SaveData): ChatGroup[] {
  const flags = new Set(save.story.flags)
  const ids = sysIds('emerald')
  const unlock = { gameClear: ids.gameClear.some((f) => flags.has(f)), national: flags.has(ids.nationalDex) }
  const seen = new Set(save.dex.seen)
  const nat = (internal: number): number => names?.dexOrder?.[internal] ?? internal
  const out: ChatGroup[] = []
  chat.groupNames.forEach((name, g) => {
    if (!groupUnlocked(g, unlock)) return
    const mons = g === EC_GROUP_MONS || g === EC_GROUP_NATIONAL
    const values = mons || g === EC_GROUP_MOVE_1 || g === EC_GROUP_MOVE_2
    let list = chat.words[g] ?? []
    if (g === EC_GROUP_MONS) list = list.filter((s) => seen.has(nat(s)))
    if (g === EC_GROUP_NATIONAL) list = list.filter((s) => nat(s) !== DEOXYS || seen.has(DEOXYS))
    const words = list.map((v) => ({ id: (g << MASK) | v, text: wordText(r, chat, names, (g << MASK) | v) })).filter((x) => x.text)
    if (values) words.sort((a, b) => a.text.localeCompare(b.text))
    if (words.length) out.push({ id: g, name, words })
  })
  return out
}
