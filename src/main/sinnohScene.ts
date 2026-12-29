// Scène d'un combat de Sinnoh lue dans la ROM Platine : fond, plateformes, dresseurs et héros animés.
import { dsTowerClassOf } from '@shared/sinnohFrontier'
import { dsTimeOfDay } from '@shared/sinnohOps'
import { chooseBattleScene, zoneBattleBg, PLATFORM, bgId } from '@shared/gen4BattleScene'
import type { G4Image, G4SceneData, G4SceneQuery, G4Trainer, G4Transition } from '@shared/gen4Scene'
import type { Img } from '@shared/dsImg'
import { sinnohZone } from '@shared/sinnoh'
import { sinnohTrainerId } from '@shared/sinnohFlags'
import { dsPng } from './nds/dsSprites'
import { battleBackground, battlePlatform } from './nds/gen4/gen4BattleBg'
import { backIndexOfClass, trainerBack, trainerFront, type TrainerSprite } from './nds/gen4/gen4BattleTrainers'
import { readDsTrainers } from './nds/gen4/gen4TrainerData'
import { transitionFor } from './nds/gen4/gen4BattleIntro'
import { effectOf, encounterArt, encounterTables } from './nds/gen4/gen4Encounter'
import { readZoneHeaders } from './nds/gen4/gen4Maps'
import type { NdsRom } from './nds/ndsRom'
import { hgssBackIndex } from './nds/hgss/hgssBacks'
import { hgssEncounter } from './nds/hgss/hgssEncounter'
import { isHgss } from './nds/hgss/hgssRom'
import { loadSave } from './saveStore'
import { platinumRom } from './sinnohData'
import { allyTrainer, demoTrainer } from './sinnohPartner'
import { isSinnoh } from './sinnohPlay'
import { isGen4Style } from '@shared/battleStyle'
import { gen4SceneOf } from '@shared/battleTerrain'
import { gameRegion } from './battleStyle'
import { gen4StyleRom, regionTerrain } from './battleStyleAssets'

const encodeTrainer = (t: TrainerSprite | null): G4Trainer | null => t && { poses: t.poses.map((p) => dsPng(p)), sequences: t.sequences }
export const g4Image = (img: Img, x = 0, y = 0): G4Image => ({ src: dsPng(img), w: img.width, h: img.height, x, y })

export function zoneBgOf(rom: NdsRom, group: number, index: number): number {
  const zone = sinnohZone(group, index)
  return zoneBattleBg(readZoneHeaders(rom).find((z) => z.id === zone)?.flags ?? 0)
}

export function sinnohBattleChoice(rom: NdsRom, q: G4SceneQuery, hour = new Date().getHours()): ReturnType<typeof chooseBattleScene> {
  const zoneBg = zoneBgOf(rom, q.group, q.index)
  const tile = q.tile ?? (q.grass ? 0x02 : q.water ? 0x15 : 0)
  return chooseBattleScene({ zoneBg, tile, surfing: q.water, hour, event: q.species === 487 && zoneBg === bgId('distorsion') ? 'giratina' : undefined })
}

/** null hors de Sinnoh ou sans ROM Platine. */
export async function sinnohScene(q: G4SceneQuery): Promise<G4SceneData | null> {
  if (!q || !Number.isInteger(q.group) || !Number.isInteger(q.index)) return null
  // style d'un autre jeu : son décor, au même genre de lieu ; dresseurs et héros restent ceux du jeu joué
  const elsewhere = q.style !== undefined && q.style !== gameRegion()
  const rom = isGen4Style(q.style) ? await gen4StyleRom(q.style) : isSinnoh() ? await platinumRom() : null
  if (!rom) return null
  const choice = elsewhere ? gen4SceneOf(await regionTerrain(q.group, q.index, q.grass === true, q.water === true, q.tile), new Date().getHours()) : sinnohBattleChoice(rom, q)
  const platform = (side: 'player' | 'enemy'): G4Image => {
    const p = battlePlatform(rom, choice.ground, side, choice.time)
    return g4Image(p, PLATFORM[side].x + p.x, PLATFORM[side].y + p.y)
  }
  const scene = { bg: dsPng(battleBackground(rom, choice.bg, choice.time)), platforms: { player: platform('player'), enemy: platform('enemy') } }
  if (elsewhere) return { ...scene, foes: [], back: null, partner: null }
  const female = (await loadSave()).intro?.gender === 1
  const data = readDsTrainers(rom)
  const classOf = (trainer: number): number | undefined => dsTowerClassOf(trainer) ?? data.trainers[trainer]?.cls
  const back = (cls: number | undefined, girl: boolean): G4Trainer | null => encodeTrainer(trainerBack(rom, (isHgss(rom) ? hgssBackIndex : backIndexOfClass)(cls ?? (girl ? 1 : 0), girl)))
  const foes = [q.trainerId, q.trainerId2].flatMap((id) => {
    const ds = id === undefined ? null : sinnohTrainerId(id)
    const cls = ds === null ? undefined : classOf(ds)
    return ds === null ? [] : [cls === undefined ? null : encodeTrainer(trainerFront(rom, cls))]
  })
  const demo = q.demo ? await demoTrainer() : null
  const ally = q.partner ? allyTrainer() : null
  return {
    ...scene,
    foes,
    back: demo === null ? back(undefined, female) : isHgss(rom) ? back(undefined, !female) : back(classOf(demo), data.female?.[classOf(demo) ?? 0] ?? !female),
    partner: ally === null ? null : back(classOf(ally), data.female?.[classOf(ally) ?? 0] ?? false)
  }
}

export interface G4TransitionQuery extends G4SceneQuery {
  ownLevel: number
  foeLevel: number
  double: boolean
}

/** Transition et écran VS du combat qui commence ; null hors de Sinnoh. */
export async function sinnohTransition(q: G4TransitionQuery): Promise<G4Transition | null> {
  const rom = isSinnoh() ? await platinumRom() : null
  if (!rom) return null
  try {
    const data = readDsTrainers(rom)
    const ds = q.trainerId === undefined ? null : sinnohTrainerId(q.trainerId)
    const t = transitionFor({
      trainerClass: ds === null ? undefined : dsTowerClassOf(ds) ?? data.trainers[ds]?.cls,
      species: q.species,
      double: q.double,
      frontier: ds !== null && dsTowerClassOf(ds) !== undefined,
      ground: sinnohBattleChoice(rom, q).ground,
      ownLevel: q.ownLevel,
      foeLevel: q.foeLevel
    })
    const female = (await loadSave()).intro?.gender === 1
    // HeartGold : classes et effets propres, choisis par ses tables
    const johto = isHgss(rom)
      ? hgssEncounter(rom, {
          cls: ds === null ? undefined : dsTowerClassOf(ds) ?? data.trainers[ds]?.cls,
          species: q.species,
          double: q.double,
          frontier: ds !== null && dsTowerClassOf(ds) !== undefined,
          ground: sinnohBattleChoice(rom, q).ground,
          night: dsTimeOfDay(new Date().getHours()) >= 3
        }, female)
      : null
    // le rival (effet 28) porte le nom que le joueur lui a donné
    const name = johto?.effect === 28 ? (await loadSave()).intro?.rivalName ?? 'Silver' : ds === null ? '' : data.names[ds] ?? ''
    const what = johto ? { kind: 'local' as const, place: johto.place } : { kind: t.kind, place: t.kind === 'local' ? t.place : undefined }
    const art = johto?.art ?? encounterArt(rom, t, female)
    return {
      ...what,
      encounter: {
        spec: johto?.spec ?? { id: effectOf(t), tables: encounterTables(rom) },
        images: Object.fromEntries(Object.entries(art.images).map(([k, v]) => [k, g4Image(v, v.x, v.y)])),
        particles: art.particles.map((b) => b.toString('base64')),
        ink: art.ink,
        name
      }
    }
  } catch (e) {
    console.error('ROM Platine, transition :', e)
    return null
  }
}
