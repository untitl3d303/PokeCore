// Fin de l'histoire d'Unys : musiques et générique de la ROM, puis le réveil dans la chambre, comme le script de la victoire
// le demande (Centre de retour et case d'arrivée).
import type { EndingView } from '@shared/ending'
import type { SaveData, SaveLocation } from '@shared/mon'
import { sinnohMapId } from '@shared/sinnoh'
import { healParty } from './heal'
import type { NdsRom } from './nds/ndsRom'
import { readGen5Credits } from './nds/gen5/gen5Ending'
import { openGen5Sound } from './nds/gen5/gen5Sound'
import { readGen5Respawns } from './nds/gen5/gen5Start'
import { unysLanding } from './nds/gen5/unysLanding'
import { openScripts } from './nds/gen5/unysScriptGame'
import { writeSave } from './saveStore'
import { unysRom } from './unysData'

const CLEAR = 9601 // script commun de la victoire
const [RESPAWN, NEXT] = [217, 220] // Centre de retour (rang) ; case d'arrivée (zone, sens, x, hauteur, z)
const SONGS = { hall: 'SEQ_BGM_E_DENDOUIRI', credits: 'SEQ_BGM_ENDING' }

export interface UnysHome { spot: SaveLocation; respawn: SaveLocation | null }

/** Lu dans le script de la victoire : les deux commandes se suivent. */
export function unysHome(rom: NdsRom): UnysHome | null {
  const { set } = openScripts(rom)
  const to = set.find(CLEAR, 0)
  const file = to && set.file(to.file)
  const cmds = file ? [...file.commands.entries()].filter(([at]) => at >= file.entries[to.entry]).sort((a, b) => a[0] - b[0]).map(([, c]) => c) : []
  const at = cmds.findIndex((c) => c.id === NEXT)
  if (at < 1 || cmds[at - 1].id !== RESPAWN) return null
  const [zone, , x, , z] = cmds[at].args
  const spot = unysLanding(rom, zone, x, z)
  const back = readGen5Respawns(rom)[cmds[at - 1].args[0] - 1]
  return spot && { spot: { group: spot.group, index: spot.index, x: spot.x, y: spot.y }, respawn: back ? { ...sinnohMapId(back.zone), x: back.x, y: back.y } : null }
}

export async function unysEnding(save: SaveData): Promise<EndingView | null> {
  const rom = await unysRom()
  if (!rom) return null
  const sound = openGen5Sound(rom)
  const song = (name: string): number | null => {
    const id = sound?.id(name) ?? -1
    return id < 0 ? null : id
  }
  return { hofSong: song(SONGS.hall), creditsSong: song(SONGS.credits), credits: readGen5Credits(rom), starters: [], player: save.trainerName }
}

/** Après le générique : équipe soignée, réveil dans la chambre. */
export async function unysEndingFinish(save: SaveData): Promise<SaveLocation | null> {
  const rom = await unysRom()
  const home = rom && unysHome(rom)
  if (!home) return null
  healParty(save)
  if (home.respawn) save.sinnohRespawn = home.respawn
  await writeSave(save)
  return home.spot
}
