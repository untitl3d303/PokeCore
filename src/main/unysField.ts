import type { BoardData } from '../shared/unysStadiumStage'
import { readAwardScreen } from './nds/gen5/gen5AwardScreen'
import { unysBoard } from './unysStadiumHost'
import type { StadiumData, StadiumSide } from '../shared/unysStadiumScreen'
import { readGen5Portrait } from './nds/gen5/gen5Portraits'
import { readGen5Trainers } from './nds/gen5/gen5Trainers'
import type { CallData } from '../shared/unysCall'
import { readGen5Call } from './nds/gen5/gen5Call'
// Vue en 3D d'Unys, côté principal : la fenêtre demande une zone, puis ses blocs ; le fil du décor les prépare.
import type { FieldReply, FieldZone } from '@shared/ds3d/fieldPack'
import { sinnohZone } from '@shared/sinnoh'
import { UNYS_COASTER, unysFlag } from '@shared/unysFlags'
import { WEB_FLAGS } from './nds/gen5/gen5FieldWebs'
import { unysSeason } from '@shared/unysSeason'
import type { CutinData } from '@shared/unysCutin'
import type { DemoData } from '@shared/unysDemo'
import { loadSave } from './saveStore'
import { readGen5Cutin } from './nds/gen5/gen5Cutin'
import { readGen5Demo } from './nds/gen5/gen5Demo'
import { sinnohGirl } from './sinnohPlay'
import { askUnysField } from './nds/gen5/unysImages'
import { unysChanges, unysOpened } from './unysData'

const MAX_BLOCKS = 64
const isPairs = (v: unknown): v is [number, number][] => Array.isArray(v) && v.length <= MAX_BLOCKS && v.every((p) => Array.isArray(p) && p.length === 2 && p.every((n) => Number.isInteger(n) && n >= 0 && n < 1024))

/** `blocks` null : la zone ; sinon ces blocs, sans les modèles et textures de `have`. null : pas de vue en 3D (image à plat). */
export async function unysField(group: unknown, index: unknown, blocks: unknown, have: unknown): Promise<FieldZone | FieldReply | DemoData | CutinData | CallData | StadiumData | BoardData | null> {
  if (!Number.isInteger(group) || !Number.isInteger(index) || (blocks !== null && !isPairs(blocks))) return null
  const o = await unysOpened()
  if (!o) return null
  try {
    const known = Array.isArray(have) ? have.filter((x): x is string => typeof x === 'string') : []
    // cinématique : numéro, puis le choix du script (le voisin de la grande roue)
    if (known[0] === 'demo') {
      const hour = new Date().getHours()
      const period = hour >= 5 && hour < 10 ? 0 : hour >= 10 && hour < 17 ? 1 : hour >= 17 && hour < 20 ? 2 : 3
      return readGen5Demo(o.rom, Number(known[1]), { param: Number(known[2]) || 0, girl: sinnohGirl(), season: unysSeason(), period })
    }
    if (known[0] === 'call') {
      const save = await loadSave()
      return readGen5Call(o.rom, Number(known[1]), { girl: sinnohGirl(), hour: new Date().getHours(), player: save.trainerName, rival: save.intro?.rivalName ?? '' })
    }
    if (known[0] === 'stade') { // grand écran du stade : classe de l'adversaire, nom de l'adversaire
      const save = await loadSave()
      const classes = readGen5Trainers(o.rom).classes
      const side = (cls: number, name: string): StadiumSide => ({ face: readGen5Portrait(o.rom, cls), name, cls: classes[cls] ?? '' })
      return { player: side(sinnohGirl() ? 1 : 0, save.trainerName), foe: side(Number(known[1]), known[2] ?? '') }
    }
    if (known[0] === 'tableau') { // tableau des matchs : [histoire, tours, gagnés, résultats, ...huit places]
      const [story, played, won, results, ...seats] = known.slice(1).map(Number)
      return await unysBoard(o.rom, story === 1, played, won, results, seats)
    }
    if (known[0] === 'resultat') { // Trial House : [duo, note, niveau, ...espèces]
      const [double, points, rank, ...team] = known.slice(1).map(Number)
      return readAwardScreen(o.rom, double === 1, points, rank, team)
    }
    // plaques du stade : la classe et le nom du joueur
    if (known[0] === 'stadium' && known[1] === 'screens') known.splice(5, 0, sinnohGirl() ? '1' : '0', (await loadSave()).trainerName)
    if (known[0] === 'cutin') return readGen5Cutin(o.rom, Number(known[1]), known[2] === 'item')
    // wagonnets au repos : le côté de chaque aiguillage vient de la partie
    if (known[0] === 'coaster' && known[1] === 'rest') {
      const { vars } = (await loadSave()).story
      known.splice(2, 0, ...[0, 1, 2, 3].map((car) => String(vars[UNYS_COASTER + car] ?? 0)))
    }
    // cocons posés : défaits d'après les drapeaux de la partie
    if (known[0] === 'web' && known[1] === 'rest') {
      const { flags } = (await loadSave()).story
      known.splice(2, 0, ...WEB_FLAGS.map((f) => (flags.includes(unysFlag(f)) ? '1' : '0')))
    }
    return await askUnysField(o.path, sinnohZone(group as number, index as number), unysSeason(), await unysChanges(), blocks, known)
  } catch (e) {
    console.error(`Unys, vue en 3D ${group as number}-${index as number} :`, e)
    return null
  }
}
