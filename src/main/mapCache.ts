import { tr } from '@shared/lang/tr'
import { app } from 'electron'
import { ARROW_WARP, SPIN_STOP, spinDir } from '@shared/spinTiles'
import { mkdir, readFile, writeFile } from 'fs/promises'
import { join } from 'path'
import {
  CACHE_VERSION,
  type CacheResult,
  type MapCacheInfo,
  type MapEntry,
  type SpriteMeta
} from '@shared/maps'
import { createReader, findMapTable, renderMap } from './gbaMaps'
import { extractBattleGfx } from './gbaBattle'
import { extractBattleBgs } from './gbaBattleBg'
import { extractMoveAnims } from './gbaMoveAnim'
import { extractOakIntro } from './gbaOakIntro'
import { extractMoney, extractTrainers } from './gbaTrainers'
import { extractListMenus, extractMultichoice } from './gbaMultichoice'
import { extractFishTexts, extractMenuWords, extractPocketNames } from './gbaStdStrings'
import { extractHeal } from './gbaHeal'
import { extractSafari } from './gbaSafari'
import { extractNewGame } from './gbaNewGame'
import { extractMapNames } from './gbaMapNames'
import { extractAi } from './gbaAi'
import { extractAudio } from './gbaAudio'
import { extractTrainerPics } from './gbaTrainerPics'
import { extractPlayerBack } from './gbaPlayerPics'
import { extractBattleTexts } from './gbaBattleText'
import { extractTms } from './gbaTms'
import { extractDex } from './gbaDex'
import { extractBattleUi } from './gbaBattleUi'
import { extractBattleTextbox } from './gbaBattleTextbox'
import { extractDialogFrame } from './gbaDialogFrame'
import { extractBalls } from './gbaBalls'
import { extractItemIcons } from './gbaItemIcons'
import { extractMonIcons } from './gbaMonIcons'
import { extractBadges } from './gbaBadges'
import { extractRegionMap } from './gbaTownMap'
import { extractGrowth } from './gbaBaseStats'
import { extractDaycare } from './gbaDaycare'
import { extractNormalFont, extractSmallFont } from './gbaBattleFont'
import { extractMonCoords } from './gbaMonCoords'
import { extractNames } from './gbaNames'
import { extractSprites } from './gbaSprites'
import { extractWild } from './gbaWild'
import { extractNurse } from './gbaNurse'
import { extractHealFx } from './gbaHealFx'
import { extractFieldFx } from './gbaFieldFx'
import { extractMugshots } from './gbaMugshot'
import { pcBlocks } from '@shared/pcAnim'
import { buildTable, findStdTable } from './gbaScripts'
import { buildScriptIr } from './scriptIr'
import { eventScriptRoots, readMapEvents } from './gbaEvents'
import { readScriptText } from './gbaText'
import { encodePng } from './png'
import { findPickupTable } from './gbaPickup'
import { encodePngRgba } from './pngRgba'
import type { BattleBgMapInfo, BattleBgMeta } from '@shared/battleBg'

export function cacheDirFor(sha1: string): string {
  return join(app.getPath('userData'), 'pokecoop-cache', sha1)
}

export async function buildMapCache(romPath: string, sha1: string): Promise<CacheResult> {
  const dir = cacheDirFor(sha1)
  try {
    const existing = JSON.parse(await readFile(join(dir, 'index.json'), 'utf-8')) as MapCacheInfo
    if (existing.version === CACHE_VERSION) return { status: 'ok', info: existing, reused: true }
  } catch {
    // pas encore de cache : on le construit
  }
  try {
    const reader = createReader(await readFile(romPath))
    const table = findMapTable(reader)
    if (!table) return { status: 'error', message: tr('Table des cartes introuvable dans cette ROM.', 'Map table not found in this ROM.') }
    await mkdir(dir, { recursive: true })
    const opTable = buildTable()
    const std = findStdTable(reader, opTable) ?? []
    const multiTable = extractMultichoice(reader)
    const listMenus = extractListMenus(reader)
    const stdStrings = extractPocketNames(reader)
    const maps: MapEntry[] = []
    const bgMaps: Record<string, BattleBgMapInfo> = {}
    for (let g = 0; g < table.groups.length; g++) {
      for (let i = 0; i < table.groups[g].length; i++) {
        try {
          let m = renderMap(reader, table.groups[g][i])
          if (!m) continue
          const events = readMapEvents(reader, table.groups[g][i])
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
          // blocs posés par les scripts (setmetatile) : on les dessine à part pour que la scène puisse les mettre en place
          const metaIds = new Set<number>()
          for (const code of Object.values(script.scripts)) for (const ins of code) if (ins[0] === 'setmetatile') metaIds.add(ins[3] & 0x3ff)
          for (const p of m.pcs) for (const b of pcBlocks(p.id)) metaIds.add(b) // écran du PC qui s'allume
          if (metaIds.size > 0) m = renderMap(reader, table.groups[g][i], [...metaIds].sort((a, b) => a - b)) ?? m
          if (m.meta) await writeFile(join(dir, `${g}-${i}-meta.png`), encodePngRgba(m.meta.width, m.meta.height, m.meta.pixels))
          await writeFile(join(dir, `${g}-${i}.png`), encodePng(m.width * 16, m.height * 16, m.pixels))
          if (m.top) await writeFile(join(dir, `${g}-${i}-top.png`), encodePngRgba(m.width * 16, m.height * 16, m.top))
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
              wildAttr: m.wildAttr.some((v) => v >> 9 !== 0 || spinDir(v & 0x1ff) || (v & 0x1ff) === SPIN_STOP || ARROW_WARP[v & 0x1ff]) ? m.wildAttr : undefined, // rencontres, cases flèche ou tapis de sortie
              script: m.meta ? { ...script, meta: { ids: m.meta.ids, coll: m.meta.coll } } : script,
              events,
              doors: m.doors ? { cells: m.doors.cells, open: m.doors.open, close: m.doors.close } : undefined,
              anim: m.anim ? { cells: m.anim.cells, phases: m.anim.phases, cols: m.anim.cols, tickMs: m.anim.tickMs, slot: m.anim.slot } : null,
              cave: m.cave,
              bike: m.bike,
              flags19: m.flags19,
              mapsec: m.mapsec,
              pcs: m.pcs,
              warps: m.warps,
              connections: m.connections,
              objects
            })
          )
          maps.push({ group: g, index: i, width: m.width, height: m.height, mapsec: m.mapsec, blocked: m.blocked })
          bgMaps[`${g}-${i}`] = { type: reader.u8(table.groups[g][i] + 0x17), grass: m.collision.includes(3) }
        } catch {
          // carte illisible : ignorée
        }
      }
    }
    try {
      const meta: Record<number, SpriteMeta> = {}
      for (const s of extractSprites(reader)) {
        await writeFile(join(dir, `spr-${s.id}.png`), s.png)
        meta[s.id] = { width: s.width, height: s.height, frames: s.frames }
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
    try {
      const bgs = extractBattleBgs(reader)
      if (bgs) {
        for (const f of bgs.files) await writeFile(join(dir, f.name), f.data)
        const meta: BattleBgMeta = { count: bgs.count, maps: bgMaps }
        await writeFile(join(dir, 'battle-bg.json'), JSON.stringify(meta))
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
      }
    } catch {
      // dresseurs illisibles : pas de combats de dresseurs
    }
    try {
      const mug = extractMugshots(reader)
      if (mug) {
        for (const f of mug.files) await writeFile(join(dir, f.name), f.data)
        await writeFile(join(dir, 'mugshot.json'), JSON.stringify(mug.meta))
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
    } catch {
      // descriptions du dex illisibles : le dex n'affiche que le nom
    }
    try {
      const tms = extractTms(reader)
      if (tms) await writeFile(join(dir, 'tms.json'), JSON.stringify(tms))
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
    } catch {
      // script de nouvelle partie introuvable : aucun PNJ caché au départ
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
      const anims = extractMoveAnims(reader)
      if (anims) {
        await writeFile(join(dir, 'moveanim.json'), JSON.stringify(anims.data))
        await writeFile(join(dir, 'moveanim-gfx.json'), JSON.stringify(anims.gfx))
      }
    } catch {
      // animations d'attaques illisibles : le combat garde les effets simples
    }
    try {
      const ui = extractBattleUi(reader)
      if (ui) for (const f of ui) await writeFile(join(dir, f.name), f.data)
      const box = extractBattleTextbox(reader)
      if (box) {
        await writeFile(join(dir, 'ui-textbox.png'), box.png)
        await writeFile(join(dir, 'ui-textbox.json'), JSON.stringify(box.palette))
      }
      const dialog = extractDialogFrame(reader)
      if (dialog) await writeFile(join(dir, 'ui-dialog.png'), dialog)
      const balls = extractBalls(reader)
      if (balls) for (const f of balls) await writeFile(join(dir, f.name), f.data)
    } catch {
      // cadres de PV illisibles : le combat garde les cadres simples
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
      // noms des lieux : la section de Bourg Palette (groupe 3, carte 0) donne le début de la table
      const first = maps.find((m) => m.group === 3 && m.index === 0)?.mapsec
      const last = Math.max(0, ...maps.filter((m) => m.group === 3).map((m) => m.mapsec))
      if (first !== undefined) {
        const mapNames = extractMapNames(reader, first, last - first + 1)
        if (mapNames) await writeFile(join(dir, 'mapnames.json'), JSON.stringify(mapNames))
      }
    } catch {
      // noms de lieux illisibles : la carte reste sans noms
    }
    try {
      // carte de la région (écran Carte / Vol) : image + grille des lieux de la ROM
      const pallet = maps.find((m) => m.group === 3 && m.index === 0)?.mapsec
      const region = pallet === undefined ? null : extractRegionMap(reader, pallet)
      if (region) {
        await writeFile(join(dir, 'regionmap.png'), region.png)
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
    return { status: 'ok', info, reused: false }
  } catch {
    return { status: 'error', message: tr("Échec de l'extraction des cartes.", 'Map extraction failed.') }
  }
}
