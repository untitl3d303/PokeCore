// Côté processus principal de l'écran 3D : modèles par identifiant Showdown, terrains, icônes, préparation retenue.
import { battleIn3d } from './battle3d'
import { battleStage } from './battle7Place'
import { compact } from './n3ds/compact'
import { app, ipcMain } from 'electron'
import { readFileSync, renameSync, writeFileSync } from 'fs'
import { join } from 'path'
import { Dex } from '@pkmn/sim'
import { IPC7V, type PlaceQuery7, type Setup7, type Stage7Data, type Stage7Info, type ViewReply7, type Icons7 } from '@shared/battle7View'
import { tr, trLang } from '@shared/lang/tr'
import { stageLabel, STAGE_ORDER } from '@shared/battle7Stages'
import { MEGA_COUNT, MEGA_FIRST } from '@shared/n3ds/effectCommands'
import { buildDex, loadIcons, type Dex7 } from './n3ds/dexData'
import { locateUltraSun } from './n3ds/dexRom'
import { loadMon } from './n3ds/loadModel'
import { loadShading } from './n3ds/loadShading'
import { diskId } from './n3ds/mons3dId'
import { readMon, writeMon } from './n3ds/mons3dCache'
import { IPC_MONS3D } from '@shared/mons3d'
import type { Rom3ds } from './n3ds/rom'
import { ultraRom } from './n3ds/ultraStore'
import { listStages, loadScene } from './n3ds/stage'
import { loadSky } from './n3ds/stageSky'

let dexCache: { rom: Rom3ds; lang: string; dex: Dex7 } | null = null

function reply<T>(run: (r: Rom3ds) => T): ViewReply7<T> {
  try {
    const rom = ultraRom()
    if (!rom) return { ok: false, error: tr('ROM Ultra-Soleil ou Ultra-Lune introuvable.', 'Ultra Sun or Ultra Moon ROM not found.'), expected: locateUltraSun().expected }
    return { ok: true, data: compact(run(rom)) }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

function dex(r: Rom3ds): Dex7 {
  const lang = trLang() === 'en' ? 'en' : 'fr'
  if (dexCache?.rom !== r || dexCache.lang !== lang) dexCache = { rom: r, lang, dex: buildDex(r, lang) }
  return dexCache.dex
}

const cacheDir = (): string => join(app.getPath('userData'), 'pokecoop-cache')

/** entrée de l'index pour une espèce ou forme (identifiant, ou « numéro:forme » pour les combats du jeu) ; sinon la forme de base de la même espèce */
export function entryFor(d: Pick<Dex7, 'index'>, species: string, female: boolean): number {
  const find = (test: (i: number) => boolean): number => d.index.findIndex((_, i) => test(i))
  const byNumber = /^(\d+):(\d+)$/.exec(species)
  if (byNumber) {
    const [num, form] = [Number(byNumber[1]), Number(byNumber[2])]
    const of = (f: number, fem: boolean): number => find((i) => d.index[i].species === num && d.index[i].form === f && d.index[i].female === fem)
    for (const [f, fem] of [[form, female], [form, false], [0, female], [0, false]] as const) if (of(f, fem) >= 0) return of(f, fem)
    return -1
  }
  const s = Dex.forGen(7).species.get(species)
  const same = find((i) => d.index[i].id === s.id && d.index[i].female === female)
  if (same >= 0) return same
  const any = find((i) => d.index[i].id === s.id)
  if (any >= 0) return any
  return find((i) => d.index[i].species === s.num && d.index[i].form === 0)
}

/** forme prise avec cet objet (Méga-Gemme ou orbe) */
export function megaFormOf(species: string, item: string): string | null {
  const gen = Dex.forGen(7)
  const s = gen.species.get(species)
  const it = gen.items.get(item)
  if (!s.exists || !it.exists) return null
  const orb = it.id === 'redorb' && s.id === 'groudon' ? 'groudonprimal' : it.id === 'blueorb' && s.id === 'kyogre' ? 'kyogreprimal' : null
  if (orb) return orb
  const to = it.megaStone?.[s.name]
  return to ? gen.species.get(to).id : null
}

/** les séquences de Méga-Évolution suivent l'ordre des formes Méga de l'index (supposé, voir docs/n3ds-attaques.md) */
export function megaEffectOf(d: Pick<Dex7, 'index'>, species: string): number | null {
  const n = d.index.filter((e) => e.kind === 'mega' && !e.female).findIndex((e) => e.id === species)
  return n >= 0 && n < MEGA_COUNT ? MEGA_FIRST + n : null
}

const setupFile = (): string => join(app.getPath('userData'), 'battle7-team.json')

/** la liste des terrains d'une ROM : lue une fois */
const stageLists = new WeakMap<object, ReturnType<typeof listStages>>()

export function registerBattle7ViewIpc(): void {
  ipcMain.handle(IPC7V.wanted, async () => {
    const on = await battleIn3d()
    // ROM ouverte et index lu d'avance, pour que le premier combat n'attende pas
    if (on) setImmediate(() => void reply((r) => {
      if (!stageLists.has(r)) stageLists.set(r, listStages(r))
      return dex(r).index.length
    }))
    return on
  })
  ipcMain.handle(IPC7V.model, (_e, species: string, shiny: boolean, female: boolean) =>
    reply((r) => {
      const d = dex(r)
      const at = entryFor(d, String(species), !!female)
      if (at < 0) throw new Error(`modèle de ${species} absent`)
      const entry = d.index[at]
      const { model, textures, motions } = loadMon(r, entry, { shiny: !!shiny, cacheDir: cacheDir() })
      // cry : espèce et forme, pour le cri à l’écran ; unisex : le même modèle pour les deux sexes
      return { model, textures, motions, shading: loadShading(r, entry.shown), cry: [entry.species, entry.form], disk: diskId(r, entry, !!shiny), unisex: entryFor(d, String(species), !female) === at }
    })
  )
  // rien sans la ROM qui a donné le modèle ; la clé et la ROM sont revérifiées avant de faire un chemin
  const sameRom = (rom: unknown): boolean => ultraRom()?.id === rom
  ipcMain.handle(IPC_MONS3D.get, (_e, rom: unknown, key: unknown) => (sameRom(rom) ? readMon(cacheDir(), rom, key) : null))
  ipcMain.handle(IPC_MONS3D.put, async (_e, rom: unknown, key: unknown, bytes: unknown) => void (sameRom(rom) && (await writeMon(cacheDir(), rom, key, bytes))))
  ipcMain.handle(IPC7V.mega, (_e, species: string, item: string) => megaFormOf(String(species), String(item)))
  ipcMain.handle(IPC7V.megaEffect, (_e, species: string) => {
    const r = reply((rom3ds) => megaEffectOf(dex(rom3ds), String(species)))
    return r.ok ? r.data : null
  })
  ipcMain.handle(IPC7V.icons, () =>
    reply((r): Icons7 => {
      const d = dex(r)
      const { width, height, rgba } = loadIcons(r)
      const byId: Record<string, number> = {}
      for (const e of d.entries) {
        const id = d.index[e.index].id
        if (id && byId[id] === undefined) byId[id] = e.icon
      }
      return { width, height, rgba, byId }
    })
  )
  ipcMain.handle(IPC7V.stages, () =>
    reply((r): Stage7Info[] => {
      const lang = trLang() === 'en' ? 'en' : 'fr'
      const rank = (p: string): number => (STAGE_ORDER.indexOf(p) + 1 || 999)
      let all = stageLists.get(r)
      if (!all) stageLists.set(r, (all = listStages(r)))
      return all
        .filter((s) => s.variant === 'G' && stageLabel(s.place, lang))
        .map((s) => ({ id: s.id, place: s.place, label: stageLabel(s.place, lang)! }))
        .sort((a, b) => rank(a.place) - rank(b.place))
    })
  )
  ipcMain.handle(IPC7V.place, async (_e, q: PlaceQuery7) => (await battleStage(q)).stage)
  ipcMain.handle(IPC7V.stage, (_e, id: number) =>
    reply((r): Stage7Data => {
      const scene = loadScene(r, Number(id), { cacheDir: cacheDir() })
      return { stages: scene.stages, sky: scene.sky ? Object.values(loadSky(r)) : null }
    })
  )
  ipcMain.handle(IPC7V.loadSetup, (): Setup7 | null => {
    try {
      return JSON.parse(readFileSync(setupFile(), 'utf-8')) as Setup7
    } catch {
      return null
    }
  })
  ipcMain.handle(IPC7V.saveSetup, (_e, setup: Setup7) => {
    writeFileSync(setupFile() + '.tmp', JSON.stringify(setup))
    renameSync(setupFile() + '.tmp', setupFile())
  })
}
