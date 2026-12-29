// Détail des attaques : règles de la génération jouée, description lue dans la ROM de la partie.
import { readFile } from 'fs/promises'
import { CATEGORY_FR, TYPE_FR } from '@shared/team'
import type { MoveDetail, MoveKey } from '@shared/moveDetail'
import { moveEffects, type EffectMove } from '@shared/moveEffect'
import { trLang } from '@shared/lang/tr'
import { withWords } from '@shared/lang/words'
import { gameDex } from './gameData'
import { loadGameNames } from './frNames'
import { activeRom, activeRomPath } from './romStore'
import { readMoveDescs } from './gbaMoveDescs'
import { anyNames } from './nds/dsFallback'
import { gen7Data } from './n3ds/gen7Data'
import { fromPlatine } from './source/platine'
import { readGen4DexTexts } from './nds/gen4/gen4Dex'
import type { NdsRom } from './nds/ndsRom'
import { isDsPlay } from './sinnohPlay'

let gba: { sha1: string; descs: string[] } | null = null
let gen4: { rom: NdsRom; descs: string[] } | null = null

async function romDescs(): Promise<string[]> {
  try {
    const fourth = await fromPlatine((rom) => {
      if (gen4?.rom !== rom) gen4 = { rom, descs: readGen4DexTexts(rom).moveDescs }
      return gen4.descs
    })
    if (fourth) return fourth
    if (isDsPlay()) return []
    const rom = await activeRom()
    if (!rom) return []
    if (gba?.sha1 !== rom.sha1) gba = { sha1: rom.sha1, descs: readMoveDescs(await readFile((await activeRomPath())!)) }
    return gba.descs
  } catch (e) {
    console.error('descriptions des attaques :', e)
    return []
  }
}

export async function moveDetails(keys: MoveKey[]): Promise<(MoveDetail | null)[]> {
  const [names, descs, ds] = await Promise.all([loadGameNames(), romDescs(), anyNames().catch(() => null)])
  let byNum: Map<number, string> | null = null
  return keys.slice(0, 64).map((key) => {
    if (typeof key === 'number') byNum ??= new Map(gameDex.moves.all().filter((m) => m.num > 0 && !m.isZ && !m.isMax).reverse().map((m) => [m.num, m.id]))
    const m = gameDex.moves.get(typeof key === 'number' ? byNum!.get(key) ?? '' : key)
    if (!m.exists) return null
    // les attaques au-delà de la ROM de la région (Random) prennent le texte de la ROM DS
    const desc = descs[m.num] || ds?.moveDescs[m.num] || gen7Data()?.moveTexts[m.num] || m.shortDesc || m.desc || ''
    return {
      id: m.id,
      name: names?.moves[m.num] || m.name,
      type: TYPE_FR[m.type.toLowerCase()] ?? m.type,
      category: CATEGORY_FR[m.category.toLowerCase()] ?? m.category,
      power: m.basePower,
      accuracy: m.accuracy === true ? 0 : m.accuracy,
      pp: m.pp,
      desc: withWords(desc.replace(/\s+/g, ' ').trim()),
      effects: moveEffects(m as unknown as EffectMove, trLang())
    }
  })
}
