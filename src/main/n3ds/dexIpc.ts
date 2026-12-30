// {#Dex} de 7e génération : canaux côté processus principal, et noms de la ROM pour le combat.
import { diskId } from './mons3dId'
import { app, ipcMain } from 'electron'
import { join } from 'path'
import { DEX7_IPC, type DexAssets7, type DexReply7 } from '../../shared/n3ds/dex'
import { registerStillsIpc } from './stills'
import { GEN7_PLAYABLE } from '../../shared/gen7Gate'
import { tr, trLang } from '../../shared/lang/tr'
import { setNames7Provider } from '../battle7Ipc'
import { namesFrom } from '../battle7Data'
import { loadGameNames } from '../frNames'
import { buildDex, loadIcons, type Dex7 } from './dexData'
import { romNames7 } from './dexNames'
import { locateUltraSun } from './dexRom'
import { gameTexts } from './dexText'
import { loadMon } from './loadModel'
import { loadShading } from './loadShading'
import { compact } from './compact'
import type { Rom3ds } from './rom'
import { ultraRom } from './ultraStore'

let seen: Rom3ds | null = null // la ROM dont viennent les fiches gardées
const byLang = new Map<string, Dex7>()

function dex(r: Rom3ds): Dex7 {
  const lang = trLang() === 'en' ? 'en' : 'fr'
  if (r !== seen) {
    byLang.clear()
    seen = r
  }
  let d = byLang.get(lang)
  if (!d) byLang.set(lang, (d = buildDex(r, lang)))
  return d
}

function reply<T>(run: (r: Rom3ds) => T): DexReply7<T> {
  try {
    const r = ultraRom()
    if (!r) return { ok: false, error: tr('ROM Ultra-Soleil ou Ultra-Lune introuvable.', 'Ultra Sun or Ultra Moon ROM not found.'), expected: locateUltraSun().expected }
    // les modèles sont des vues sur de gros fichiers : sans compact, chaque envoi en emporte des dizaines de Mo
    return { ok: true, data: compact(run(r)) }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

/** tout ce qu'il faut pour dessiner l'entrée `index` */
function assetsOf(r: Rom3ds, index: number, shiny: boolean): DexAssets7 {
  const entry = dex(r).index[index]
  if (!entry) throw new Error(`entrée ${index} inconnue`)
  const { model, textures, motions } = loadMon(r, entry, { shiny, cacheDir: join(app.getPath('userData'), 'pokecoop-cache') })
  return { model, textures, motions, shading: loadShading(r, entry.shown), cry: [entry.species, entry.form], disk: diskId(r, entry, !!shiny) }
}

export function registerDex7Ipc(): void {
  if (!GEN7_PLAYABLE) return
  registerStillsIpc((species, female, shiny, forme) => {
    const r = ultraRom()
    if (!r) return null
    const d = dex(r)
    const mine = d.entries.filter((e) => e.species === species && (forme ? d.index[e.index].id === forme : e.form === 0))
    const entry = mine.find((e) => e.female === female) ?? mine[0]
    return entry ? compact(assetsOf(r, entry.index, shiny)) : null
  })
  ipcMain.handle(DEX7_IPC.list, () => reply((r) => dex(r).entries))
  ipcMain.handle(DEX7_IPC.icons, () => reply((r) => loadIcons(r)))
  ipcMain.handle(DEX7_IPC.sheet, (_e, species: number) => reply((r) => dex(r).sheet(species)))
  ipcMain.handle(DEX7_IPC.model, (_e, index: number, shiny: boolean) =>
    reply((r) => assetsOf(r, index, !!shiny))
  )
  // les noms du combat viennent d'Ultra-Soleil quand sa ROM est là, sinon des ROM déjà lues par l'appli
  setNames7Provider(async () => {
    const r = ultraRom()
    return r ? romNames7(dex(r), gameTexts(r, trLang() === 'en' ? 'en' : 'fr')) : namesFrom(await loadGameNames())
  })
}
