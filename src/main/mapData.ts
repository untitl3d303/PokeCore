import type { TruckInfo } from '@shared/truckScene'
import { PIKE_MAPS } from '@shared/frontierPike'
import { tr } from '@shared/lang/tr'
import { readFile } from 'fs/promises'
import { SURF_BLOB_ID, type BlobDir, type FieldFxMeta } from '@shared/fieldFx'
import { join } from 'path'
import { isDsRegion, isRegion, type DsRegion, type Region } from '@shared/game'
import type {
  MapConnection,
  MapDataResult,
  ObjectEvent,
  SpriteMeta,
  SpriteSheet,
  WarpEvent
} from '@shared/maps'
import type { MapAnimInfo } from '@shared/maps'
import type { DoorCell, DoorInfo, DoorStep } from '@shared/doorAnim'
import type { ScriptIR } from '@shared/scriptIr'
import type { WildTables } from '@shared/wild'
import { EMPTY_EVENTS, type MapEvents } from '@shared/mapEvents'
import { cacheDirFor } from './mapCache'
import { setsOpponentGfx } from '@shared/battleTent'
import { listRoms, romPathOf } from './romStore'
import { canPlayRegion } from '@shared/romKinds'
import { getSinnohMapData } from './sinnohData'
import { sinnohGirl } from './sinnohPlay'
import { ACRO_BIKE_SHEET, ACRO_BIKE_SHEET_GIRL } from '@shared/bike'
import { EM_FISH_GFX } from '@shared/fishing'
import { ROM_VAR_SPECIALS } from '@shared/daycare'
import { activeReader, romSpecial } from './romSpecials'
import { decorSpriteGfx } from './gbaDecor'
import { isBaseMap } from '@shared/secretBase'
import { loadSbOwners } from './sbBattle'
import { roomHoldsDolls } from '@shared/decorations'
import { warmBerries } from './berries'
import { lilycoveRom } from './lilycoveSpecials'
import { S as LADY } from '@shared/lilycoveLady'
import { hillMapInject } from './trainerHillMap'
import { towerFloorArt } from './trainerTower'
import { pyramidMapInject } from './pyramidFloorMap'
import { getUnysMapData } from './unysData'

// Images d'objet des poupées et coussins (lues dans la table des décorations de la ROM) ; rien si la ROM est illisible.
async function decorSprites(): Promise<number[]> {
  try {
    const r = await activeReader()
    return r ? decorSpriteGfx(r) : []
  } catch {
    return []
  }
}

// Sinnoh, Johto : la carte vient de la ROM DS (Platine, HeartGold).
async function sinnohMapData(region: DsRegion, group: number, index: number): Promise<MapDataResult> {
  const roms = await listRoms()
  const info = roms[region]
  const path = canPlayRegion(roms, region) ? await romPathOf(region) : null
  if (region === 'johto' && (!info || !path)) return { status: 'error', message: tr('Il faut la ROM HeartGold pour jouer à Johto.', 'You need the HeartGold ROM to play in Johto.') }
  if (!info || !path) return { status: 'error', message: tr('Il faut la ROM Platine pour jouer à Sinnoh.', 'You need the Platinum ROM to play in Sinnoh.') }
  return getSinnohMapData(path, info.sha1, group, index, sinnohGirl())
}

export async function getMapData(
  region: Region,
  group: number,
  index: number
): Promise<MapDataResult> {
  const valid = (n: number): boolean => Number.isInteger(n) && n >= 0 && n <= 255
  if (!isRegion(region) || !valid(group) || !valid(index)) {
    return { status: 'error', message: tr('Carte invalide.', 'Invalid map.') }
  }
  if (region === 'unys') return getUnysMapData(group, index)
  if (isDsRegion(region)) return sinnohMapData(region, group, index)
  const rom = (await listRoms())[region]
  if (!rom) return { status: 'error', message: tr('Aucune ROM importée pour cette région.', 'No ROM imported for this region.') }
  const dir = cacheDirFor(rom.sha1)
  if (region === 'hoenn') warmBerries()
  try {
    const png = await readFile(join(dir, `${group}-${index}.png`))
    const meta = JSON.parse(await readFile(join(dir, `${group}-${index}.json`), 'utf-8')) as {
      width: number
      height: number
      collision: number[]
      ledges?: number[]
      elevations?: number[]
      walls?: number[]
      wildAttr?: number[]
      reflect?: import('@shared/stepFxRules').ReflectMask
      counters?: number[]
      script?: ScriptIR
      events?: MapEvents
      cave?: number
      weather?: number
      bike?: number
      flags19?: number
      mapsec?: number
      anim?: { cells: { x: number; y: number }[]; phases: number; cols: number; tickMs?: number; slot?: number[] } | null
      doors?: { cells: DoorCell[]; open: DoorStep[]; close: DoorStep[] }
      pcs?: { x: number; y: number; id?: number }[]
      feeders?: { x: number; y: number }[]
      warps?: WarpEvent[]
      connections?: MapConnection[]
      mapType?: number
      diveTo?: { group: number; index: number }
      emergeTo?: { group: number; index: number }
      objects?: ObjectEvent[]
      truck?: TruckInfo
      blocks?: number[]
      layouts?: Record<number, import('@shared/maps').LayoutCell[]>
      stepFx?: import('@shared/stepFx').StepCallbacks
    }
    const objects = meta.objects ?? []
    if (region === 'hoenn') await hillMapInject(group, index, meta, objects) // Butte d'entraînement : dresseurs, blocs et script de l'étage
    const pyramid = region === 'hoenn' ? await pyramidMapInject(group, index, meta, objects) : null // Pyramide : étage tiré et menu
    let animInfo: MapAnimInfo | null = null
    if (meta.anim) {
      try {
        const animPng = await readFile(join(dir, `${group}-${index}-anim.png`))
        animInfo = { ...meta.anim, pngBase64: animPng.toString('base64') }
      } catch {
        // bande d'animation absente : décor fixe
      }
    }

    let doorInfo: DoorInfo | undefined
    if (meta.doors) {
      try {
        doorInfo = { ...meta.doors, pngBase64: (await readFile(join(dir, `${group}-${index}-door.png`))).toString('base64') }
      } catch {
        // image des portes absente : pas d'animation
      }
    }

    if (meta.script?.meta) {
      try {
        meta.script.meta.pngBase64 = (await readFile(join(dir, `${group}-${index}-meta.png`))).toString('base64')
      } catch {
        meta.script.meta = undefined // image absente : setmetatile sans effet visible
      }
    }

    let topPng: string | null = null
    try {
      topPng = (await readFile(join(dir, `${group}-${index}-top.png`))).toString('base64')
    } catch {
      // pas de couche « dessus » : rien ne passe devant le joueur
    }
    let borderPng: string | null = null
    try {
      borderPng = (await readFile(join(dir, `${group}-${index}-border.png`))).toString('base64')
    } catch {
      // pas de bordure lisible : fond noir hors de la carte
    }

    let spriteMeta: Record<string, SpriteMeta> = {}
    try {
      spriteMeta = JSON.parse(await readFile(join(dir, 'sprites.json'), 'utf-8')) as Record<
        string,
        SpriteMeta
      >
    } catch {
      // pas de sprites dans le cache : le jeu garde les carrés
    }
    // 0 = joueur à pied, 2 = joueur sur Surf (planche aux pas identiques, repérée dans la ROM), 1 = joueur à vélo (planche 32x32)
    // 4 = joueur qui pêche (12 images), 3 = pose « attaque de terrain » (CS), 1000 = monture de Surf (effet de terrain de la ROM)
    const ids = new Set<number>([0, 1, 2, 3, 4, SURF_BLOB_ID])
    // Tour des Dresseurs : images des dresseurs de l'étage et blocs de sa mise en page (défis Double et K.O.)
    const towerArt = region === 'kanto' ? await towerFloorArt(group, index) : null
    for (const g of towerArt?.gfx ?? []) ids.add(g)
    if (towerArt?.meta && meta.script) meta.script.meta = towerArt.meta
    if (region === 'hoenn') ids.add(ACRO_BIKE_SHEET).add(ACRO_BIKE_SHEET_GIRL).add(EM_FISH_GFX[0]).add(EM_FISH_GFX[1]).add(111).add(112) // pêche : 137 / 138 ; Émeraude : héros et héroïne sur le vélo Cross
    for (const o of objects) ids.add(o.graphicsId)
    if (region === 'hoenn' && (isBaseMap(group, index) || roomHoldsDolls(meta.wildAttr))) for (const g of await decorSprites()) ids.add(g) // poupées et coussins posés dans la base
    if (region === 'hoenn' && isBaseMap(group, index)) for (const g of (await loadSbOwners())?.gfx ?? []) ids.add(g) // personnage du propriétaire
    // objets à image variable (240 à 255 = variables 0x4010 à 0x401F) : on charge les images que les scripts de la carte leur donnent
    const contestHall = Object.values(meta.script?.scripts ?? {}).some((code) => code.some((ins) => ins[0] === 'startcontest'))
    let contestDone = false
    for (const code of Object.values(meta.script?.scripts ?? {})) {
      for (const [op, v, val] of code) if (op === 'setvar' && v >= 0x4010 && v <= 0x401f) ids.add(val)
      // image donnée par un special exécuté dans la ROM (vieil homme du Centre de Lavandia : VarSet(VAR_OBJ_GFX_ID_0, barde))
      for (const [op, id] of code) {
        if (op !== 'special' || !ROM_VAR_SPECIALS.includes(id)) continue
        for (const [k, val] of Object.entries((await romSpecial(id)) ?? {})) if (Number(k) >= 0x4010 && Number(k) <= 0x401f) ids.add(val)
      }
      // dames du Centre de Nénucrique (SetLilycoveLadyGfx, EM364) : les 3 dames et les 5 monstres possibles (la dame du jour dépend de la partie)
      if (code.some((ins) => ins[0] === 'special' && ins[1] === LADY.gfx)) {
        const lc = await lilycoveRom()
        for (const g of [...(lc?.gfx.lady ?? []), ...(lc?.gfx.mon ?? [])]) ids.add(g)
      }
      // salles des concours : public (createvobject), spectateurs tirés au hasard (setvar VAR_TEMP_1) et images des 3 adversaires (SetContestTrainerGfxIds)
      for (const ins of code) if (ins[0] === 'createvobject') ids.add(ins[1] as number)
      for (const ins of code) if (contestHall && ins[0] === 'setvar' && ins[1] === 0x8001) ids.add(ins[2] as number)
      if (contestHall && !contestDone) {
        contestDone = true
        try {
          const c = JSON.parse(await readFile(join(dir, 'contest.json'), 'utf-8')) as { data?: { opponents?: { gfx: number }[] } }
          for (const o of c.data?.opponents ?? []) ids.add(o.gfx)
        } catch {
          // pas de données de concours dans le cache : les adversaires restent invisibles
        }
      }
      // image donnée par un special (salle de combat de la Tente : factory_setopponentgfx) : toutes les images possibles des dresseurs
      if (setsOpponentGfx(code)) {
        try {
          const t = JSON.parse(await readFile(join(dir, 'battle-tent.json'), 'utf-8')) as { objGfx?: Record<number, number> }
          for (const g of Object.values(t.objGfx ?? {})) ids.add(g)
          const fr = JSON.parse(await readFile(join(dir, 'battle-frontier.json'), 'utf-8').catch(() => '{}')) as { brainGfx?: number; brainGfxAll?: number[] } // maîtres de la Zone de Combat
          for (const g of [fr.brainGfx, ...(fr.brainGfxAll ?? [])]) if (g) ids.add(g)
        } catch {
          // pas de données de tente dans le cache : l'adversaire reste invisible
        }
      }
    }
    const sprites: Record<number, SpriteSheet> = {}
    for (const id of ids) {
      const m = spriteMeta[String(id)]
      if (!m) continue
      try {
        const data = await readFile(join(dir, `spr-${id}.png`))
        sprites[id] = { ...m, pngBase64: data.toString('base64') }
      } catch {
        // sprite absent : carré à la place
      }
    }

    let surfBlobDirs: BlobDir[] | undefined
    try {
      surfBlobDirs = (JSON.parse(await readFile(join(dir, 'fieldfx.json'), 'utf-8')) as FieldFxMeta).blobDirs ?? undefined
    } catch {
      // pas d'effets de terrain dans le cache : Surf sans monture
    }

    let wildRates: { land?: number; water?: number } | undefined
    try {
      const wild = JSON.parse(await readFile(join(dir, 'wild.json'), 'utf-8')) as Record<string, WildTables>
      const t = wild[`${group}-${index}`]
      if (t) wildRates = { land: t.land?.rate, water: t.water?.rate }
    } catch {
      // pas de table sauvage dans le cache : aucune rencontre
    }
    if (!wildRates && group === 26 && index === PIKE_MAPS.wild) {
      // salle sauvage de la Fosse de Combat : sa table est à part (taux lu dans la ROM, extraction de la Zone de Combat)
      try {
        const rate = (JSON.parse(await readFile(join(dir, 'battle-frontier.json'), 'utf-8')) as { pike?: { rate: number } }).pike?.rate
        if (rate) wildRates = { land: rate }
      } catch {
        // pas encore extraite : lue au premier défi
      }
    }

    return {
      status: 'ok',
      map: {
        dark: meta.cave === 1,
        bikeOk: meta.bike !== 0, // absent (vieux cache) : permis
        runOk: meta.flags19 === undefined || (meta.flags19 & 2) !== 0, // Chaussures de course : pas dans les bâtiments
        mapsec: meta.mapsec,
        weather: meta.weather,
        width: meta.width,
        height: meta.height,
        collision: meta.collision,
        ledges: meta.ledges,
        elevations: meta.elevations,
        walls: meta.walls,
        wildAttr: meta.wildAttr,
        reflect: meta.reflect,
        wildRates: pyramid?.floor ? { land: pyramid.floor.wildRate } : wildRates,
        counters: meta.counters,
        anim: animInfo,
        doors: doorInfo,
        topPngBase64: pyramid?.floor ? pyramid.floor.top : topPng,
        borderPngBase64: pyramid?.floor ? pyramid.floor.border : borderPng,
        ...(pyramid && { pyramid: pyramid.info, entrance: pyramid.floor?.entrance }),
        events: meta.events ?? EMPTY_EVENTS,
        scriptIr: meta.script ?? null,
        pcs: meta.pcs ?? [],
        feeders: meta.feeders,
        warps: meta.warps ?? [],
        connections: meta.connections ?? [],
        underwater: meta.mapType === 5 || undefined,
        diveTo: meta.diveTo,
        emergeTo: meta.emergeTo,
        objects,
        sprites,
        surfBlobDirs,
        truck: meta.truck,
        blocks: meta.blocks,
        layouts: meta.layouts,
        stepFx: meta.stepFx,
        pngBase64: pyramid?.floor?.png ?? png.toString('base64')
      }
    }
  } catch {
    return { status: 'error', message: tr('Cartes absentes du cache : réimporte ta ROM.', 'Maps missing from the cache: re-import your ROM.') }
  }
}
