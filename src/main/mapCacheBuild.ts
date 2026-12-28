// Construction du cache d'une ROM (cartes, images, textes) : aucun import d'Electron, tourne dans un fil séparé (mapCacheWorker.ts).
import { ARROW_WARP, SPIN_STOP, spinDir } from '@shared/spinTiles'
import { mkdir, readFile, writeFile } from 'fs/promises'
import { join } from 'path'
import {
  CACHE_VERSION,
  type MapCacheInfo,
  type MapEntry,
  type SpriteMeta
} from '@shared/maps'
import { createReader, engineOf, findMapTable, renderMap } from './gbaMaps'
import { profileOf } from '@shared/gameProfile'
import { extractBattleGfx } from './gbaBattle'
import { extractBattleBgs } from './gbaBattleBg'
import { extractBgVariants } from './gbaBattleBgVariants'
import { extractMoveAnims } from './gbaMoveAnim'
import { extractOakIntro } from './gbaOakIntro'
import { extractBirchIntro } from './gbaBirchIntro'
import { extractMoney, extractTrainers } from './gbaTrainers'
import { extractBattleMusic } from './gbaBattleMusic'
import { extractWeather } from './gbaWeather'
import { readCableCarScene } from './gbaCableCarScene'
import { readLavaFx } from './gbaLavaFx'
import { readSparkle } from './gbaSbSparkle'
import { FX_BLOCKS } from '@shared/secretBaseFx'
import { extractRotGate } from './gbaRotGate'
import { findFlashRadii } from './gbaFlash'
import { extractEasyChat } from './gbaEasyChat'
import { extractListMenus, extractMultichoice } from './gbaMultichoice'
import { extractFishTexts, extractMenuWords, extractPocketNames, extractSizeHolder } from './gbaStdStrings'
import { SIZE_HOLDER_KEY } from '@shared/sizeRecord'
import { extractHeal } from './gbaHeal'
import { extractSafari } from './gbaSafari'
import { extractNewGame } from './gbaNewGame'
import { extractMapNames } from './gbaMapNames'
import { extractAi } from './gbaAi'
import { extractAudio } from './gbaAudio'
import { extractTrainerPics } from './gbaTrainerPics'
import { extractPlayerBack } from './gbaPlayerPics'
import { extractBattleTexts } from './gbaBattleText'
import { extractTms, extractTutorMoves } from './gbaTms'
import { extractDex } from './gbaDex'
import { findHoennDex } from './gbaDexOrder'
import { extractBattleUi } from './gbaBattleUi'
import { extractBattleTextbox } from './gbaBattleTextbox'
import { extractMenuScreens } from './gbaMenuScreens'
import { extractDialogArrow, extractDialogFrame, extractMenuFrame } from './gbaDialogFrame'
import { extractBalls } from './gbaBalls'
import { extractItemIcons } from './gbaItemIcons'
import { extractMonIcons } from './gbaMonIcons'
import { extractBadges } from './gbaBadges'
import { extractRegionMap } from './gbaTownMap'
import { extractGrowth } from './gbaBaseStats'
import { extractDaycare } from './gbaDaycare'
import { extractVsSeeker } from './gbaVsSeeker'
import { extractEgg } from './gbaEgg'
import { extractNarrowFont, extractNormalFont, extractSmallFont } from './gbaBattleFont'
import { extractMonCoords } from './gbaMonCoords'
import { extractNames } from './gbaNames'
import { extractSprites } from './gbaSprites'
import { extractWild } from './gbaWild'
import { extractNurse } from './gbaNurse'
import { extractHealFx, extractHealMeta } from './gbaHealFx'
import { extractFieldFx } from './gbaFieldFx'
import { extractStepFx } from './gbaStepFx'
import { writeStepFx } from './gbaStepFxCache'
import { extractMugshots } from './gbaMugshot'
import { extractTransitions } from './gbaTransitionGfx'
import { extractBerries, packBerries } from './gbaBerries'
import { extractEnding } from './gbaEnding'
import { PC_ON_SPECIALS, pcBlocks, pcPairs, type PcEffect } from '@shared/pcAnim'
import { extractPcEffect } from './gbaPcEffect'
import { extractPcItems } from './gbaPcItems'
import { buildTable, findStdTable } from './gbaScripts'
import { buildScriptIr } from './scriptIr'
import { eventScriptRoots, readMapEvents } from './gbaEvents'
import { SECRET_BASE_OPEN_BLOCKS } from './gbaSecretBase'
import { trickDoorEvents } from './gbaTrickHouse'
import { arrowCells, arrowStart } from '@shared/rotatingTiles'
import { isBaseMap, isSbBehavior } from '@shared/secretBase'
import { hasStepFx } from '@shared/stepFxRules'
import { decorTileBlocks } from './gbaDecor'
import { BALLOON_POP_TILES, MB_BALLOON } from '@shared/secretBaseMats'
import { readScriptText } from './gbaText'
import { encodePng } from './png'
import { findPickupTable } from './gbaPickup'
import { encodePngRgba } from './pngRgba'
import { findTruck } from './gbaTruck'
import { extractWallClock } from './gbaWallClock'
import { extractSlotMachine } from './gbaSlotMachineGfx'
import { extractRoulette } from './gbaRouletteGfx'
import { extractBlender } from './gbaBlender'
import { extractContest } from './gbaContest'
import { extractContestGfx } from './gbaContestGfx'
import { extractContestHall } from './gbaContestHall'
import { extractStarterChoose } from './gbaStarterChoose'
import { extractWallyBattle } from './gbaWallyBattle'
import { extractPokenavTutorial } from './gbaPokenav'
import { extractBattleTent } from './gbaBattleTent'
import { extractFrontier } from './gbaFrontier'
import { extractTrainerHill } from './gbaTrainerHill'
import { gridSpecialIds, layoutBlocks } from './romMauville'
import { GRID_SPECIALS } from '@shared/mauville'
import { extractIcefall, extractStepCallbacks } from './gbaStepCallbacks'
import { stepBlocks } from '@shared/stepFx'
import { layoutCells } from './gbaLayouts'
import { addKantoExtras } from './kantoCache'
import type { LayoutCell } from '@shared/maps'
import type { BattleBgMapInfo, BattleBgMeta } from '@shared/battleBg'

// 'table' = table des cartes introuvable, 'fail' = extraction interrompue (phrases pour le joueur : mapCache.ts)
export type BuildResult = { info: MapCacheInfo } | { error: 'table' | 'fail' }

export async function writeMapCache(romPath: string, sha1: string, dir: string): Promise<BuildResult> {
  try {
    const reader = createReader(await readFile(romPath))
    const prof = profileOf(engineOf(reader))
    const table = findMapTable(reader)
    if (!table) return { error: 'table' }
    await mkdir(dir, { recursive: true })
    const opTable = buildTable(prof.engine)
    const std = findStdTable(reader, opTable) ?? []
    const multiTable = extractMultichoice(reader)
    const listMenus = extractListMenus(reader)
    const holder = extractSizeHolder(reader)
    const stdStrings = holder ? { ...(extractPocketNames(reader) ?? {}), [SIZE_HOLDER_KEY]: holder } : extractPocketNames(reader)
    const maps: MapEntry[] = []
    let truck: ReturnType<typeof findTruck> = null
    try {
      truck = findTruck(reader) // camion de départ d'Émeraude : scène d'arrivée
    } catch {
      truck = null
    }
    let pcFx: PcEffect | null = null
    try {
      pcFx = extractPcEffect(reader) // écran du PC qui s'allume (blocs éteint / allumé par lieu)
      if (pcFx) await writeFile(join(dir, 'pcEffect.json'), JSON.stringify(pcFx))
    } catch {
      pcFx = null
    }
    const pairs = pcPairs(pcFx)
    let stepFx: ReturnType<typeof extractStepCallbacks> = null // cendres, sols fendus (setstepcallback)
    try {
      stepFx = engineOf(reader) === 'emerald' ? extractStepCallbacks(reader) : extractIcefall(reader)
    } catch {
      stepFx = null // fonctions illisibles : herbe et sols restent tels quels
    }
    try {
      const pcItems = extractPcItems(reader) // PC du joueur : objets de départ et places
      if (pcItems) await writeFile(join(dir, 'pcItems.json'), JSON.stringify(pcItems))
    } catch {
      // PC du joueur sans objets de départ (30 places)
    }
    const bgMaps: Record<string, BattleBgMapInfo> = {}
    for (let g = 0; g < table.groups.length; g++) {
      for (let i = 0; i < table.groups[g].length; i++) {
        try {
          let m = renderMap(reader, table.groups[g][i])
          if (!m) continue
          const events = readMapEvents(reader, table.groups[g][i])
          if (prof.engine === 'emerald') events.bgs.push(...trickDoorEvents(reader, m.behaviors, m.width)) // portes de la Maison Piège (script choisi par le code du jeu)
          const objects = m.objects.map((o) => {
            let text: string | undefined
            try {
              text = readScriptText(reader, o.script) ?? undefined
            } catch {
              text = undefined
            }
            return { ...o, text }
          })
          const script = buildScriptIr(reader, opTable, std, [...objects.map((o) => o.script), ...eventScriptRoots(events)], multiTable, stdStrings, listMenus)
          const rotStart = arrowStart(script.scripts)
          if (rotStart !== null) script.rotArrows = arrowCells(layoutBlocks(reader, table.groups[g][i]).blocks, m.width, rotStart) // flèches de la Maison Piège 7 et de l'arène d'Algatia
          // blocs posés par les scripts (setmetatile) : on les dessine à part pour que la scène puisse les mettre en place
          const metaIds = new Set<number>()
          for (const code of Object.values(script.scripts)) for (const ins of code) if (ins[0] === 'setmetatile') metaIds.add(ins[3] & 0x3ff)
          for (const p of m.pcs) for (const b of pcBlocks(pairs, p.id)) metaIds.add(b) // écran du PC qui s'allume
          const baseMap = prof.engine === 'emerald' && isBaseMap(g, i) // cartes des bases secrètes : décorations posées et retirées, blocs d'origine
          if (baseMap) {
            for (const b of decorTileBlocks(reader)) metaIds.add(b)
            for (const b of FX_BLOCKS) metaIds.add(b) // porte ouverte, ornement de sable écroulé
            for (const b of layoutBlocks(reader, table.groups[g][i]).blocks) metaIds.add(b & 0x3ff)
          }
          if (events.bgs.some((b) => b.kind === 8)) for (const b of SECRET_BASE_OPEN_BLOCKS) metaIds.add(b) // emplacements de bases secrètes : entrée ouverte
          // PC allumé par un script (chambre : specials 214 / EM217) : tous les blocs éteint / allumé de la ROM
          if (Object.values(script.scripts).some((c) => c.some((ins) => ins[0] === 'special' && PC_ON_SPECIALS.includes(ins[1] as number))))
            for (const p of pcFx?.places ?? []) metaIds.add(p.off).add(p.on)
          // arène de Voltère : specials qui posent des blocs (exécutés dans la ROM) -> grille de départ et blocs possibles
          const gridMap = Object.values(script.scripts).some((c) => c.some((ins) => ins[0] === 'special' && GRID_SPECIALS.includes(ins[1] as number)))
          if (gridMap) {
            const scripted = Object.values(script.scripts).flat().filter((ins) => ins[0] === 'setmetatile').map((ins) => ({ x: ins[1] as number, y: ins[2] as number, id: (ins[3] as number) & 0x3ff, imp: ins[4] !== 0 }))
            for (const b of gridSpecialIds(reader, table.groups[g][i], scripted)) metaIds.add(b)
          }
          // fonctions « à chaque pas » de la carte : herbe balayée, trous des sols fendus (blocs de la ROM)
          const stepIds = Object.values(script.scripts).flat().filter((ins) => ins[0] === 'setstepcallback').map((ins) => ins[1] as number)
          const stepHere = stepFx && stepBlocks(stepFx, stepIds).length > 0 ? stepFx : undefined
          if (stepHere) for (const b of stepBlocks(stepHere, stepIds)) metaIds.add(b)
          const truckHere = truck && truck.group === g && truck.index === i ? truck.info : undefined
          for (const d of truckHere?.door ?? []) metaIds.add(d.closed) // porte du camion fermée pendant la scène
          // autres mises en page de la carte (setmaplayoutindex) : cases qui changent, blocs à dessiner à part
          const layouts: Record<number, LayoutCell[]> = {}
          for (const code of Object.values(script.scripts))
            for (const ins of code)
              if (ins[0] === 'setmaplayoutindex' && !layouts[ins[1] as number]) {
                try {
                  const cells = layoutCells(reader, table.groups[g][i], ins[1] as number)
                  if (cells && cells.length > 0) layouts[ins[1] as number] = cells
                } catch (e) {
                  console.error(`[cache] mise en page ${ins[1]} de la carte ${g}-${i} illisible`, e) // la carte elle-même est gardée
                }
              }
          for (const cells of Object.values(layouts)) for (const c of cells) metaIds.add(c.id)
          if (prof.engine === 'firered') addKantoExtras(reader, table.groups[g][i], g, i, script, metaIds) // téléporteur, lumières de la Ligue
          if (metaIds.size > 0) m = renderMap(reader, table.groups[g][i], [...metaIds].sort((a, b) => a - b)) ?? m
          if (baseMap && m.meta) {
            // ballons : les images « éclaté » sont les 3 blocs qui suivent (reconnus au comportement du bloc)
            const mm = m.meta
            const pops = mm.ids.flatMap((id, k) => (mm.beh[k] === MB_BALLOON ? Array.from({ length: BALLOON_POP_TILES }, (_, n) => id + 1 + n) : [])).filter((id) => !metaIds.has(id))
            if (pops.length > 0) {
              for (const id of pops) metaIds.add(id)
              m = renderMap(reader, table.groups[g][i], [...metaIds].sort((a, b) => a - b)) ?? m
            }
          }
          if (m.meta) await writeFile(join(dir, `${g}-${i}-meta.png`), encodePngRgba(m.meta.width, m.meta.height, m.meta.pixels))
          await writeFile(join(dir, `${g}-${i}.png`), encodePng(m.width * 16, m.height * 16, m.pixels))
          if (m.top) await writeFile(join(dir, `${g}-${i}-top.png`), encodePngRgba(m.width * 16, m.height * 16, m.top))
          if (m.border) await writeFile(join(dir, `${g}-${i}-border.png`), encodePngRgba(m.border.width, m.border.height, m.border.pixels))
          if (m.anim) await writeFile(join(dir, `${g}-${i}-anim.png`), encodePng(m.anim.width, m.anim.height, m.anim.pixels))
          if (m.doors) {
            try {
              await writeFile(join(dir, `${g}-${i}-door.png`), encodePngRgba(m.doors.width, m.doors.height, m.doors.pixels))
            } catch {
              m.doors = null // portes illisibles : les passages restent sans animation
            }
          }
          await writeFile(
            join(dir, `${g}-${i}.json`),
            JSON.stringify({
              width: m.width,
              height: m.height,
              collision: m.collision,
              counters: m.counters.length > 0 ? m.counters : undefined,
              ledges: m.ledges.some((v) => v > 0) ? m.ledges : undefined,
              elevations: new Set(m.elevations).size > 1 ? m.elevations : undefined, // une seule hauteur : rien ne bloque
              walls: m.walls.some((v) => v > 0) ? m.walls : undefined,
              wildAttr: m.wildAttr.some((v) => v >> 9 !== 0 || spinDir(v & 0x1ff) || (v & 0x1ff) === SPIN_STOP || ARROW_WARP[v & 0x1ff] || isSbBehavior(v & 0x1ff) || hasStepFx(v & 0x1ff)) ? m.wildAttr : undefined, // rencontres, cases flèche, tapis de sortie, effets sous les pieds
              reflect: m.reflect,
              script: m.meta ? { ...script, meta: { ids: m.meta.ids, coll: m.meta.coll, beh: m.meta.beh } } : script,
              events,
              doors: m.doors ? { cells: m.doors.cells, open: m.doors.open, close: m.doors.close } : undefined,
              anim: m.anim ? { cells: m.anim.cells, phases: m.anim.phases, cols: m.anim.cols, tickMs: m.anim.tickMs, slot: m.anim.slot } : null,
              cave: m.cave,
              weather: m.weather || undefined,
              truck: truckHere,
              stepFx: stepHere,
              layouts: Object.keys(layouts).length > 0 ? layouts : undefined,
              blocks: gridMap || stepHere || baseMap ? layoutBlocks(reader, table.groups[g][i]).blocks : undefined,
              bike: m.bike,
              flags19: m.flags19,
              mapsec: m.mapsec,
              pcs: m.pcs,
              feeders: m.feeders.length > 0 ? m.feeders : undefined,
              warps: m.warps,
              connections: m.connections,
              mapType: m.mapType,
              diveTo: m.diveTo,
              emergeTo: m.emergeTo,
              objects
            })
          )
          const type = reader.u8(table.groups[g][i] + 0x17)
          maps.push({ group: g, index: i, width: m.width, height: m.height, mapsec: m.mapsec, blocked: m.blocked, type })
          const scene = reader.u8(table.groups[g][i] + 0x1b)
          const sandy = prof.engine === 'emerald' && (reader.u8(table.groups[g][i] + 0x16) === 8 || (g === 0 && i === 28)) // tempête de sable ; Route 113 (carte 0-28 : table des cartes d'Émeraude)
          bgMaps[`${g}-${i}`] = { type, grass: m.collision.includes(3), ...(scene > 0 && scene < 9 ? { scene } : {}), ...(sandy ? { sandy } : {}) }
        } catch (e) {
          console.error(`[cache] carte ${g}-${i} illisible`, e) // ignorée, mais jamais en silence (Atalanopolis a manqué ainsi)
        }
      }
    }
    try {
      const meta: Record<number, SpriteMeta> = {}
      for (const s of extractSprites(reader)) {
        await writeFile(join(dir, `spr-${s.id}.png`), s.png)
        meta[s.id] = { width: s.width, height: s.height, frames: s.frames, ...(s.still ? { still: true } : {}) }
      }
      try {
        // effets sous les pieds (herbes, sable, eau, déguisements)
        const sf = extractStepFx(reader)
        if (sf) await writeStepFx(dir, sf)
      } catch {
        // illisibles : on marche sans effets
      }
      try {
        // effets de terrain : monture de Surf (planche SURF_BLOB_ID), bandeaux des CS, sons de Coupe / Éclate-Roc
        const ff = extractFieldFx(reader)
        if (ff) {
          for (const file of ff.files) await writeFile(join(dir, file.name), file.data)
          if (ff.blob) {
            await writeFile(join(dir, `spr-${ff.blob.id}.png`), ff.blob.png)
            meta[ff.blob.id] = { width: ff.blob.width, height: ff.blob.height, frames: ff.blob.frames }
          }
          await writeFile(join(dir, 'fieldfx.json'), JSON.stringify(ff.meta))
        }
      } catch {
        // effets de terrain illisibles : pas de monture ni de bandeau
      }
      await writeFile(join(dir, 'sprites.json'), JSON.stringify(meta))
    } catch {
      // sprites illisibles : le jeu garde les carrés
    }
    try {
      const fx = extractHealFx(reader)
      if (fx) await writeFile(join(dir, 'healfx.png'), encodePngRgba(fx.width, fx.height, fx.pixels))
      const fxMeta = extractHealMeta(reader)
      if (fxMeta) await writeFile(join(dir, 'healfx.json'), JSON.stringify(fxMeta))
    } catch {
      // images de la machine de soin illisibles : le soin reste sans animation
    }
    try {
      const nurse = extractNurse(reader)
      if (nurse) await writeFile(join(dir, 'nurse.json'), JSON.stringify(nurse))
    } catch {
      // textes de l'infirmière illisibles : textes de secours
    }
    try {
      await writeFile(join(dir, 'wild.json'), JSON.stringify(extractWild(reader)))
      const fish = extractFishTexts(reader)
      if (fish) await writeFile(join(dir, 'fishing.json'), JSON.stringify(fish))
    } catch {
      // rencontres illisibles : pas de combats sauvages
    }
    try {
      const safari = extractSafari(reader)
      if (safari) await writeFile(join(dir, 'safari.json'), JSON.stringify(safari))
    } catch {
      // Parc Safari illisible : textes de secours, pas de scripts de fin
    }
    try {
      const names = extractNames(reader)
      if (names) await writeFile(join(dir, 'names.json'), JSON.stringify({ ...names, words: extractMenuWords(reader) ?? undefined }))
    } catch {
      // noms illisibles : le combat garde les noms anglais
    }
    try {
      const battle = extractBattleGfx(reader)
      if (battle) {
        for (const f of battle.files) await writeFile(join(dir, f.name), f.data)
        await writeFile(join(dir, 'battle.json'), JSON.stringify({ mons: battle.count }))
      }
    } catch {
      // images de combat illisibles
    }
    let bgMeta: BattleBgMeta | null = null
    try {
      const bgs = extractBattleBgs(reader)
      if (bgs) {
        for (const f of bgs.files) await writeFile(join(dir, f.name), f.data)
        bgMeta = { count: bgs.count, maps: bgMaps }
        await writeFile(join(dir, 'battle-bg.json'), JSON.stringify(bgMeta))
      }
    } catch {
      // décors illisibles : le combat garde le dégradé
    }
    try {
      const pickup = findPickupTable(reader)
      if (pickup) await writeFile(join(dir, 'pickup.json'), JSON.stringify(pickup))
    } catch {
      // pas de table : le talent Ramassage ne trouve rien
    }
    try {
      const trainers = extractTrainers(reader)
      if (trainers) {
        await writeFile(join(dir, "trainers.json"), JSON.stringify(trainers))
        for (const f of extractTrainerPics(reader, trainers.map((t) => t.pic))) await writeFile(join(dir, f.name), f.data)
        try {
          const v = bgMeta && prof.engine === 'emerald' ? extractBgVariants(reader, trainers) : null // décors d arène, du Conseil des 4, des légendaires
          if (v && bgMeta) {
            for (const f of v.files) await writeFile(join(dir, f.name), f.data)
            await writeFile(join(dir, 'battle-bg.json'), JSON.stringify({ ...bgMeta, variants: v.variants, trainerBg: v.trainerBg }))
          }
        } catch {
          // décors spéciaux illisibles : décor normal
        }
        try {
          const music = extractBattleMusic(reader, trainers) // musiques de combat / victoire / rencontre / capture
          if (music) await writeFile(join(dir, 'battleMusic.json'), JSON.stringify(music))
        } catch {
          // musiques de combat : valeurs de Rouge Feu par défaut
        }
      }
    } catch {
      // dresseurs illisibles : pas de combats de dresseurs
    }
    try {
      const words = prof.engine === 'emerald' ? extractEasyChat(reader) : null // phrase à la mode de Myokara
      if (words) await writeFile(join(dir, 'easychat.json'), JSON.stringify(words))
    } catch {
      // mots illisibles : phrase vide
    }
    try {
      const weather = extractWeather(reader) // teintes (ombre), brouillard, cases météo
      if (weather) {
        for (const f of weather.files) await writeFile(join(dir, f.name), f.data)
        weather.data.flash = findFlashRadii(reader) ?? undefined // obscurité des grottes (Flash par niveaux)
        await writeFile(join(dir, 'weather.json'), JSON.stringify(weather.data))
      }
    } catch {
      // météo illisible : terrain toujours sans effet
    }
    try {
      const cc = prof.engine === 'emerald' ? readCableCarScene(reader) : null // scène du téléphérique (décors, cabine, musique)
      if (cc) {
        for (const f of cc.files) await writeFile(join(dir, f.name), f.data)
        await writeFile(join(dir, 'cablecar.json'), JSON.stringify(cc.meta))
      }
    } catch {
      // scène illisible : le trajet se fait sans elle
    }
    try {
      const lava = prof.engine === 'emerald' ? readLavaFx(reader) : null // nuage de cendre et geyser de l'arène de Vermilava
      if (lava) {
        for (const f of lava.files) await writeFile(join(dir, f.name), f.data)
        await writeFile(join(dir, 'lavafx.json'), JSON.stringify(lava.meta))
      }
    } catch {
      // images illisibles : l'arène de Vermilava garde le passage simple
    }
    try {
      const sparkle = prof.engine === 'emerald' ? readSparkle(reader) : null // paillettes du tapis brillant des bases secrètes
      if (sparkle) {
        await writeFile(join(dir, sparkle.sheet.png), sparkle.png)
        await writeFile(join(dir, 'sbsparkle.json'), JSON.stringify(sparkle.sheet))
      }
    } catch {
      // image illisible : le tapis brillant reste sans paillettes (la clochette sonne quand même)
    }
    try {
      const gates = prof.engine === 'emerald' ? extractRotGate(reader) : null // portes tournantes (Cimetronelle, Maison des Pièges)
      if (gates) {
        await writeFile(join(dir, gates.data.png), gates.png)
        await writeFile(join(dir, 'rotgate.json'), JSON.stringify(gates.data))
      }
    } catch {
      // portes illisibles : l'arène de Cimetronelle sera sans puzzle
    }
    try {
      const mug = extractMugshots(reader)
      if (mug) {
        for (const f of mug.files) await writeFile(join(dir, f.name), f.data)
        await writeFile(join(dir, 'mugshot.json'), JSON.stringify(mug.meta))
        const tr = extractTransitions(reader, mug.src)
        if (tr) {
          for (const f of tr.files) await writeFile(join(dir, f.name), f.data)
          await writeFile(join(dir, 'transition.json'), JSON.stringify(tr.meta))
        }
      }
    } catch {
      // portraits illisibles : transition normale contre le Conseil 4
    }
    try {
      for (const f of extractPlayerBack(reader)) await writeFile(join(dir, f.name), f.data)
    } catch {
      // dos du joueur illisibles : le combat n'affiche pas Red
    }
    try {
      const dex = extractDex(reader)
      if (dex) await writeFile(join(dir, 'dex.json'), JSON.stringify(dex))
      // dex régional : Hoenn en Émeraude (ordre lu dans la ROM), Kanto (n° 1 à 151) en Rouge Feu / Vert Feuille
      const regional = prof.engine === 'emerald' ? findHoennDex(reader) : Array.from({ length: 151 }, (_, i) => i + 1)
      if (regional) await writeFile(join(dir, 'regionalDex.json'), JSON.stringify(regional))
    } catch {
      // descriptions du dex illisibles : le dex n'affiche que le nom
    }
    try {
      const tms = extractTms(reader)
      if (tms) await writeFile(join(dir, 'tms.json'), JSON.stringify(tms))
      const tutors = extractTutorMoves(reader)
      if (tutors) await writeFile(join(dir, 'tutors.json'), JSON.stringify(tutors))
    } catch {
      // table des CT illisible : les CT ne s'enseignent pas
    }
    try {
      const heal = extractHeal(reader)
      if (heal) await writeFile(join(dir, 'heal.json'), JSON.stringify(heal))
    } catch {
      // lieux de soin illisibles : retour à Bourg Palette
    }
    try {
      const ng = extractNewGame(reader)
      if (ng) await writeFile(join(dir, 'newgame.json'), JSON.stringify(ng))
      const berries = extractBerries(reader) // Émeraude : la lecture fouille toute la ROM (plusieurs secondes), faite une seule fois ici
      if (berries) await writeFile(join(dir, 'berries.json'), JSON.stringify(packBerries(berries, ng?.berries ?? [])))
    } catch {
      // script de nouvelle partie introuvable : aucun PNJ caché au départ
    }
    try {
      await writeFile(join(dir, 'ending.json'), JSON.stringify(extractEnding(reader))) // starters, chanson et générique de fin
    } catch {
      // générique illisible : relu dans la ROM à la demande (endingStore.ts)
    }
    try {
      const money = extractMoney(reader)
      if (money) await writeFile(join(dir, 'money.json'), JSON.stringify(money))
    } catch {
      // table d'argent illisible : multiplicateur par défaut
    }
    try {
      const intro = extractOakIntro(reader)
      if (intro) {
        await writeFile(join(dir, 'oak-intro.json'), JSON.stringify({ texts: intro.texts, meta: intro.meta }))
        for (const f of intro.files) await writeFile(join(dir, f.name), f.data)
      }
    } catch {
      // discours d'ouverture illisible : la partie démarre sans
    }
    try {
      const birch = extractBirchIntro(reader)
      if (birch) {
        await writeFile(join(dir, 'birch-intro.json'), JSON.stringify({ texts: birch.texts, meta: birch.meta }))
        for (const f of birch.files) await writeFile(join(dir, f.name), f.data)
      }
    } catch {
      // discours du Prof. Seko illisible (Émeraude) : la partie démarre sans
    }
    try {
      const wc = extractWallClock(reader)
      if (wc) {
        await writeFile(join(dir, 'wallclock.json'), JSON.stringify(wc.meta))
        for (const f of wc.files) await writeFile(join(dir, f.name), f.data)
      }
    } catch {
      // horloge murale illisible (Émeraude) : le script continue sans écran
    }
    try {
      const sc = extractStarterChoose(reader)
      if (sc) {
        await writeFile(join(dir, 'starter-choose.json'), JSON.stringify(sc.meta))
        for (const f of sc.files) await writeFile(join(dir, f.name), f.data)
      }
    } catch {
      // sac du Prof. Seko illisible (Émeraude) : le script continue sans écran (aucun starter)
    }
    try {
      const pn = prof.engine === 'emerald' ? extractPokenavTutorial(reader) : null
      if (pn) await writeFile(join(dir, 'pokenav.json'), JSON.stringify(pn))
    } catch {
      // textes du PokéNav illisibles (Émeraude) : le tutoriel passe sans écran
    }
    try {
      const wb = extractWallyBattle(reader)
      if (wb) await writeFile(join(dir, 'wally-battle.json'), JSON.stringify(wb))
    } catch {
      // capture guidée de Timmy illisible (Émeraude) : le script continue sans combat
    }
    try {
      const tent = prof.engine === 'emerald' ? extractBattleTent(reader) : null
      if (tent) await writeFile(join(dir, 'battle-tent.json'), JSON.stringify(tent))
      const frontier = tent ? extractFrontier(reader, tent) : null // Tour de Combat (Zone de Combat)
      if (frontier) await writeFile(join(dir, 'battle-frontier.json'), JSON.stringify(frontier))
    } catch {
      // Tente de combat de Poivressel illisible (Émeraude) : l'accueil refuse le défi
    }
    try {
      const hill = prof.engine === 'emerald' ? extractTrainerHill(reader, table) : null // Butte d'entraînement : défis, étages, prix
      if (hill) await writeFile(join(dir, 'trainer-hill.json'), JSON.stringify(hill))
    } catch {
      // Butte d'entraînement illisible (Émeraude) : lue dans la ROM au premier défi
    }
    try {
      const slot = prof.engine === 'emerald' ? extractSlotMachine(reader) : null
      if (slot) {
        await writeFile(join(dir, 'slot-machine.json'), JSON.stringify(slot.meta))
        for (const f of slot.files) await writeFile(join(dir, f.name), f.data)
      }
    } catch {
      // machines à sous illisibles (Émeraude) : le joueur garde ses jetons, la machine ne s'allume pas
    }
    try {
      const roulette = prof.engine === 'emerald' ? extractRoulette(reader) : null
      if (roulette) {
        await writeFile(join(dir, 'roulette.json'), JSON.stringify(roulette.meta))
        for (const f of roulette.files) await writeFile(join(dir, f.name), f.data)
      }
    } catch {
      // roulette illisible (Émeraude) : la table de la salle de jeux ne s'ouvre pas
    }
    try {
      const blender = prof.engine === 'emerald' ? extractBlender(reader) : null
      if (blender) await writeFile(join(dir, 'blender.json'), JSON.stringify(blender))
    } catch {
      // mixeur à baies illisible (Émeraude) : la machine du hall des concours ne s'allume pas
    }
    try {
      const data = prof.engine === 'emerald' ? extractContest(reader) : null
      const gfx = data ? extractContestGfx(reader) : null
      if (data && gfx) await writeFile(join(dir, 'contest.json'), JSON.stringify({ data, gfx, moveNames: extractNames(reader)?.moves ?? [], hall: extractContestHall(reader) }))
    } catch {
      // concours illisibles (Émeraude) : l'écran de concours ne s'ouvre pas
    }
    try {
      const anims = extractMoveAnims(reader)
      if (anims) {
        await writeFile(join(dir, 'moveanim.json'), JSON.stringify(anims.data))
        await writeFile(join(dir, 'moveanim-gfx.json'), JSON.stringify(anims.gfx))
      }
    } catch {
      // animations d'attaques illisibles : le combat garde les effets simples
    }
    try {
      const ui = extractBattleUi(reader, prof.engine === 'emerald')
      if (ui) for (const f of ui) await writeFile(join(dir, f.name), f.data)
      const box = extractBattleTextbox(reader)
      if (box) {
        await writeFile(join(dir, 'ui-textbox.png'), box.png)
        await writeFile(join(dir, 'ui-textbox.json'), JSON.stringify(box.palette))
      }
      const dialog = extractDialogFrame(reader)
      if (dialog) await writeFile(join(dir, 'ui-dialog.png'), dialog)
      const arrow = prof.engine === 'emerald' ? extractDialogArrow(reader) : null
      if (arrow) await writeFile(join(dir, 'ui-arrow.png'), arrow)
      const menuFrame = extractMenuFrame(reader)
      if (menuFrame) await writeFile(join(dir, 'ui-menu.png'), menuFrame)
      const balls = extractBalls(reader)
      if (balls) for (const f of balls) await writeFile(join(dir, f.name), f.data)
    } catch {
      // cadres de PV illisibles : le combat garde les cadres simples
    }
    try {
      const screens = extractMenuScreens(reader)
      if (screens) {
        for (const f of screens.files) await writeFile(join(dir, f.name), f.data)
        await writeFile(join(dir, 'menu-screens.json'), JSON.stringify(screens.info))
      }
    } catch {
      // écrans Équipe et Sac illisibles : le combat garde les listes simples
    }
    try {
      const badges = extractBadges(reader)
      if (badges) for (const f of badges) await writeFile(join(dir, f.name), f.data)
    } catch {
      // badges illisibles : la boîte à badges affiche des formes vides
    }
    try {
      const icons = extractItemIcons(reader)
      if (icons) for (const f of icons) await writeFile(join(dir, f.name), f.data)
    } catch {
      // icônes d'objets illisibles : les menus restent sans icône
    }
    try {
      const monIcons = extractMonIcons(reader)
      if (monIcons) for (const f of monIcons) await writeFile(join(dir, f.name), f.data)
    } catch {
      // icônes de monstres illisibles : pas de compagnon qui suit sur la carte
    }
    try {
      // noms des lieux : la section du village de départ (Bourg Palette 3.0, Bourg-en-Vol 0.9) donne le début de la table
      const first = maps.find((m) => m.group === prof.home.group && m.index === prof.home.index)?.mapsec
      const last = Math.max(0, ...maps.filter((m) => m.group === prof.townGroup).map((m) => m.mapsec))
      if (first !== undefined) {
        const mapNames = extractMapNames(reader, first, last - first + 1)
        if (mapNames) await writeFile(join(dir, 'mapnames.json'), JSON.stringify(mapNames))
      }
    } catch {
      // noms de lieux illisibles : la carte reste sans noms
    }
    try {
      // carte de la région (écran Carte / Vol) : image + grille des lieux de la ROM
      const pallet = maps.find((m) => m.group === prof.home.group && m.index === prof.home.index)?.mapsec
      const region = pallet === undefined ? null : extractRegionMap(reader, pallet)
      if (region) {
        // une image par carte : Kanto puis les Îles Sevii 1-2-3, 4-5, 6-7 ; Hoenn : une seule
        for (let k = 0; k < region.pngs.length; k++) await writeFile(join(dir, `regionmap-${k}.png`), region.pngs[k])
        if (region.icon) await writeFile(join(dir, 'regionmap-icon.png'), region.icon)
        await writeFile(join(dir, 'regionmap.json'), JSON.stringify(region.info))
      }
    } catch {
      // carte de la région illisible : l'écran Carte dit « indisponible »
    }
    try {
      const texts = extractBattleTexts(reader)
      if (texts) await writeFile(join(dir, 'battle-text.json'), JSON.stringify(texts))
    } catch {
      // textes de combat illisibles : les phrases par défaut restent
    }
    try {
      const ai = extractAi(reader)
      if (ai) await writeFile(join(dir, 'ai.json'), JSON.stringify(ai))
    } catch {
      // IA de combat illisible : l'adversaire garde l'ancienne IA simple
    }
    try {
      const font = extractSmallFont(reader)
      if (font) await writeFile(join(dir, 'font-small.json'), JSON.stringify(font))
      const normal = extractNormalFont(reader)
      if (normal) await writeFile(join(dir, 'font-normal.json'), JSON.stringify(normal))
      const growth = extractGrowth(reader)
      if (growth) await writeFile(join(dir, 'growth.json'), JSON.stringify(growth))
      const daycare = extractDaycare(reader)
      if (daycare) await writeFile(join(dir, 'daycare.json'), JSON.stringify(daycare))
      const vsSeeker = extractVsSeeker(reader)
      if (vsSeeker) await writeFile(join(dir, 'vs-seeker.json'), JSON.stringify(vsSeeker))
      const egg = extractEgg(reader) // image d'oeuf et animation d'éclosion
      if (egg) for (const f of egg.files) await writeFile(join(dir, f.name), f.data)
      const coords = extractMonCoords(reader)
      if (coords) await writeFile(join(dir, 'mon-coords.json'), JSON.stringify(coords))
    } catch {
      // police ou décalages illisibles : valeurs par défaut
    }
    try {
      const headers: Record<string, number> = {}
      for (let g = 0; g < table.groups.length; g++) for (let i = 0; i < table.groups[g].length; i++) headers[`${g}-${i}`] = table.groups[g][i]
      const audio = extractAudio(reader, headers)
      if (audio) await writeFile(join(dir, 'audio.json'), JSON.stringify(audio))
    } catch {
      // son illisible : le jeu reste muet
    }
    const info: MapCacheInfo = { version: CACHE_VERSION, romSha1: sha1, tableOffset: table.tableOffset, maps }
    await writeFile(join(dir, 'index.json'), JSON.stringify(info))
    return { info }
  } catch {
    return { error: 'fail' }
  }
}
