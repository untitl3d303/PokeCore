// Étages de la Butte d'entraînement dans les cartes : les 4 cartes de la ROM n'ont qu'un décor de départ, l'étage est « généré » (blocs,
// collisions) et les 2 dresseurs sont posés à leur place (images, direction, portée de vue). Les blocs possibles de tous les étages sont
// dessinés une fois (hill-meta.png, cache) et le script des dresseurs de la ROM est joint à la carte. Appelé par mapData.getMapData.
import { readFile, writeFile } from 'fs/promises'
import { join } from 'path'
import type { ObjectEvent } from '@shared/maps'
import { ROM_BASE, type IrInstr, type ScriptIR } from '@shared/scriptIr'
import { HILL_PRIMARY_METATILES, floorCells, floorOfMap, trainerSpot, type HillData } from '@shared/trainerHill'
import { cacheDirFor } from './mapCache'
import { activeRom, activeRomPath } from './romStore'
import { createReader, renderMap } from './gbaMaps'
import { buildTable } from './gbaScripts'
import { buildScriptIr } from './scriptIr'
import { encodePngRgba } from './png'
import { loadTentData } from './battleTent'
import { hillState, loadHill } from './trainerHill'

const BOY_1 = 7 // image de repli d'un dresseur dont la classe n'est pas dans les listes de la Zone de Combat (OBJ_EVENT_GFX_BOY_1)

interface HillMeta { ids: number[]; coll: number[]; beh: number[]; pngBase64: string }
const memo = new Map<string, { meta: HillMeta | null; code: IrInstr[] | null }>()

// Blocs de tous les étages de tous les défis, dessinés avec la carte du 1er étage ; code du script des dresseurs.
async function assets(d: HillData): Promise<{ meta: HillMeta | null; code: IrInstr[] | null }> {
  const rom = await activeRom()
  if (!rom) return { meta: null, code: null }
  const hit = memo.get(rom.sha1)
  if (hit) return hit
  const dir = cacheDirFor(rom.sha1)
  let meta: HillMeta | null = null
  let code: IrInstr[] | null = null
  try {
    meta = { ...(JSON.parse(await readFile(join(dir, 'hill-meta.json'), 'utf-8')) as Omit<HillMeta, 'pngBase64'>), pngBase64: (await readFile(join(dir, 'hill-meta.png'))).toString('base64') }
    code = JSON.parse(await readFile(join(dir, 'hill-script.json'), 'utf-8')) as IrInstr[]
  } catch {
    // pas encore dessinés : lus dans la ROM une fois
  }
  if (!meta || !code) {
    try {
      const path = await activeRomPath()
      if (path) {
        const r = createReader(await readFile(path))
        const ids = [...new Set(d.modes.flatMap((m) => m.floors.flatMap((f) => f.tiles)))].map((t) => t + HILL_PRIMARY_METATILES).sort((a, b) => a - b)
        const m = renderMap(r, d.header, ids)
        if (m?.meta) {
          const png = encodePngRgba(m.meta.width, m.meta.height, m.meta.pixels)
          await writeFile(join(dir, 'hill-meta.json'), JSON.stringify({ ids: m.meta.ids, coll: m.meta.coll, beh: m.meta.beh })).catch(() => undefined)
          await writeFile(join(dir, 'hill-meta.png'), png).catch(() => undefined)
          meta = { ids: m.meta.ids, coll: m.meta.coll, beh: m.meta.beh, pngBase64: png.toString('base64') }
        }
        const ir = buildScriptIr(r, buildTable('emerald'), [], [ROM_BASE + d.script])
        code = ir.scripts[String(d.script)] ?? null
        if (code) await writeFile(join(dir, 'hill-script.json'), JSON.stringify(code)).catch(() => undefined)
      }
    } catch {
      // ROM illisible : étage sans blocs ni dresseurs
    }
  }
  const out = { meta, code }
  memo.set(rom.sha1, out)
  return out
}

// Étage de cette carte pour le défi en cours, ou -1.
export async function hillFloorHere(group: number, index: number): Promise<number> {
  const d = await loadHill()
  return d ? floorOfMap(d.maps, group, index) : -1
}

// Cases de l'étage (à poser par setmetatile côté écran) : null si la carte n'est pas un étage ou si aucun défi n'est en cours.
export async function hillFloorCells(group: number, index: number): Promise<{ x: number; y: number; id: number; imp: boolean }[] | null> {
  const d = await loadHill()
  const f = d ? floorOfMap(d.maps, group, index) : -1
  if (!d || f < 0) return null
  const s = await hillState()
  return s.active ? floorCells((d.modes[s.mode] ?? d.modes[0]).floors[f]) : null
}

// Joint à la carte les dresseurs de l'étage, le script de la ROM et les blocs (appelé avant le chargement des images des personnages).
export async function hillMapInject(group: number, index: number, meta: { script?: ScriptIR | null }, objects: ObjectEvent[]): Promise<void> {
  const d = await loadHill()
  const f = d ? floorOfMap(d.maps, group, index) : -1
  if (!d || f < 0 || !meta.script) return
  const s = await hillState()
  if (!s.active) return
  const a = await assets(d)
  if (!a.code) return
  const tent = await loadTentData()
  const floor = (d.modes[s.mode] ?? d.modes[0]).floors[f]
  meta.script.scripts[String(d.script)] = a.code
  if (a.meta) meta.script.meta = a.meta
  floor.trainers.forEach((t, i) => {
    const spot = trainerSpot(floor, i)
    objects.push({ localId: i + 1, graphicsId: tent?.objGfx[t.cls] ?? BOY_1, x: spot.x, y: spot.y, trainer: true, sight: spot.sight, script: ROM_BASE + d.script, movement: spot.movement, range: 0, flag: 0 })
  })
}
