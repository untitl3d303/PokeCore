import { parkedNpcs } from '@shared/parkedNpcs'
import { PYRAMID_MAPS } from '@shared/frontierPyramid'
import type { MapData, MapDataResult } from '@shared/maps'
import type { Region } from '@shared/game'
import { neighborOrigin, stepsToNeighbor, type Spawn } from '@shared/transition'
import { coveredBy } from '@shared/mapFrame'
import { sinnohMapId } from '@shared/sinnoh'
import { SAFARI_ZONE } from '@shared/johtoSafari'
import type { NeighborView } from './MapScene'
import { LruCache, cached } from './lruCache'
import { loadBerryField, markBerryObjects } from './berryField'

// Cartes déjà demandées (un passage de bord relié la réutilise : pas d'attente).
// Assez grand pour la carte actuelle, ses voisines et les voisines de ses voisines (préchargées).
const maps = new LruCache<string, Promise<MapDataResult>>(24)

// Région de la partie lancée (posée par GameView au départ) : la clé du cache la contient, Kanto et Hoenn ne se mélangent pas.
let mapRegion: Region = 'kanto'
// Mémoires lues dans la ROM (son, icônes, noms de lieux) : vidées quand la partie change de ROM (Rouge Feu <-> Émeraude).
const regionListeners = new Set<() => void>()
let lastRegion: Region | null = null
export function onRomRegionChange(fn: () => void): void {
  regionListeners.add(fn)
}
// Vide ces mémoires tout de suite (autre ROM DS ou autre choix d'images).
export function clearRomCaches(): void {
  for (const fn of regionListeners) fn()
}
export function setMapRegion(r: Region): void {
  mapRegion = r
  if (lastRegion !== r) for (const fn of regionListeners) fn()
  lastRegion = r
}
/** Région dont le moteur s'applique : Johto et Unys se jouent avec celui de Sinnoh (même console, mêmes numéros). */
export function getMapRegion(): Exclude<Region, 'johto' | 'unys'> {
  return mapRegion === 'johto' || mapRegion === 'unys' ? 'sinnoh' : mapRegion
}
/** Vraie région de la partie, Johto compris. */
export function getPlayRegion(): Region {
  return mapRegion
}

// Cartes à reconstruire (Sinnoh : planches du héros choisi en cours de partie)
export function clearMapCache(): void {
  maps.clear()
}

export function getMapCached(group: number, index: number): Promise<MapDataResult> {
  const region = mapRegion
  // Johto, Parc Safari : ses zones changent avec le Customiseur, la carte est relue à chaque fois
  const park = sinnohMapId(SAFARI_ZONE)
  if (region === 'johto' && group === park.group && index === park.index) return window.api.getMap(region, group, index)
  // Unys, Trouée Cachée : ce qu'elle contient change
  const grotto = sinnohMapId(518)
  if (region === 'unys' && group === grotto.group && index === grotto.index) return window.api.getMap(region, group, index)
  // Émeraude, Pyramide de Combat : l'étage (et son sommet) est tiré à chaque fois
  if (region === 'hoenn' && group === 26 && (index === PYRAMID_MAPS.floor || index === PYRAMID_MAPS.top)) return window.api.getMap(region, group, index)
  return cached(maps, `${region}-${group}-${index}`, () => window.api.getMap(region, group, index))
}

// Images déjà décodées (clé = le PNG en base64) : la voisine affichée devient la carte actuelle sans redécoder ses images,
// et les sprites communs (joueur, PNJ) ne sont décodés qu'une fois.
const images = new LruCache<string, Promise<HTMLImageElement>>(128)

export function decodeCached(b64: string): Promise<HTMLImageElement> {
  return cached(images, b64, async () => {
    const img = new Image()
    img.src = `data:image/png;base64,${b64}`
    await img.decode()
    return img
  })
}

// Cartes reliées à `cur` par ses connexions (haut/bas/gauche/droite), placées selon le décalage de l'en-tête.
export async function loadNeighbors(cur: MapData): Promise<NeighborView[]> {
  const views = await Promise.all(
    cur.connections.map(async (c): Promise<NeighborView | null> => {
      try {
        const r = await getMapCached(c.group, c.index)
        if (r.status !== 'ok') return null
        const m = r.map
        const { ox, oy } = c.at ? { ox: c.at.x, oy: c.at.y } : neighborOrigin(c.dir, c.offset, cur.width, cur.height, m.width, m.height)
        const blocked = new Set<number>()
        for (const o of m.objects ?? []) {
          // PNJ qui restent en place (pas de drapeau) : on ne marche pas dessus avant de les voir
          if (o.flag === 0 && o.x >= 0 && o.y >= 0 && o.x < m.width && o.y < m.height) blocked.add(o.y * m.width + o.x)
        }
        const [image, topImage] = await Promise.all([decodeCached(m.pngBase64), m.topPngBase64 ? decodeCached(m.topPngBase64) : null])
        const animImg = m.anim ? await decodeCached(m.anim.pngBase64).catch(() => null) : null
        const anim = m.anim && animImg ? { image: animImg, cells: m.anim.cells, phases: m.anim.phases, cols: m.anim.cols, slot: m.anim.slot, tickMs: m.anim.tickMs } : null
        const sprites: NeighborView['sprites'] = {}
        await Promise.all(
          Object.entries(m.sprites ?? {}).map(async ([id, s]) => {
            const img = await decodeCached(s.pngBase64).catch(() => null)
            if (img) sprites[Number(id)] = { image: img, width: s.width, height: s.height, frames: s.frames, still: s.still, drop: s.drop, flat: s.flat }
          })
        )
        // arbres à baies de la voisine (Émeraude) : leur image selon la baie et le stade, pas celle d'un PNJ ; sol vide = rien de dessiné
        const berryField = await loadBerryField(m.objects ?? [], m.scriptIr?.scripts).catch(() => null)
        if (berryField) Object.assign(sprites, berryField.sprites)
        const parked = parkedNpcs(m) // rangés dans un coin : la console n'affiche pas les habitants d'à côté
        const objects = markBerryObjects(m.objects ?? [], m.scriptIr?.scripts, berryField).filter((o) => !parked.has(o.localId))
        return { group: c.group, index: c.index, ox, oy, width: m.width, height: m.height, collision: m.collision, ledges: m.ledges, elevations: m.elevations, owned: m.owned, lift: m.lift, liftOver: m.liftOver, wildAttr: m.wildAttr, reflect: m.reflect, blocked, objects, sprites, image, topImage, anim, berry: berryField?.trees }
      } catch (e) {
        console.error('Carte voisine illisible', c, e)
        return null
      }
    })
  )
  return views.filter((v): v is NeighborView => v !== null)
}

// Décor autour d'une carte (images seulement), décodé ; les pièces cachées entièrement sous une voisine sont laissées.
export interface SceneryView {
  x: number // cases de la carte
  y: number
  image: HTMLImageElement
  topImage: HTMLImageElement | null
}

export async function loadScenery(cur: MapData, neighbors: NeighborView[]): Promise<SceneryView[]> {
  const views = await Promise.all(
    (cur.scenery ?? []).map(async (p): Promise<SceneryView | null> => {
      try {
        const [image, topImage] = await Promise.all([decodeCached(p.pngBase64), p.topPngBase64 ? decodeCached(p.topPngBase64) : null])
        if (coveredBy(neighbors, p.x, p.y, Math.ceil(image.width / 16), Math.ceil(image.height / 16))) return null
        return { x: p.x, y: p.y, image, topImage }
      } catch (e) {
        console.error('Décor illisible', p.x, p.y, e)
        return null
      }
    })
  )
  return views.filter((v): v is SceneryView => v !== null)
}

// Toutes les images dont la carte a besoin quand elle devient la carte actuelle.
function mapImages(m: MapData): string[] {
  const out = [m.pngBase64]
  if (m.topPngBase64) out.push(m.topPngBase64)
  if (m.anim) out.push(m.anim.pngBase64)
  if (m.doors) out.push(m.doors.pngBase64)
  if (m.scriptIr?.meta?.pngBase64) out.push(m.scriptIr.meta.pngBase64)
  for (const s of Object.values(m.sprites ?? {})) out.push(s.pngBase64)
  for (const p of m.scenery ?? []) out.push(p.pngBase64, ...(p.topPngBase64 ? [p.topPngBase64] : []))
  return out
}

// Sort de `left` la connexion dont la carte est la plus proche du joueur (il passera sans doute ce bord-là en premier).
async function takeNearest(cur: MapData, left: MapData['connections'], at: Spawn | null): Promise<MapData['connections'][number]> {
  if (!at || left.length < 2) return left.shift()!
  const steps = await Promise.all(left.map(async (c) => {
    const r = await getMapCached(c.group, c.index).catch(() => null) // déjà en mémoire : elle est affichée à côté
    if (r?.status !== 'ok') return Infinity
    const { width, height } = r.map
    return stepsToNeighbor({ ...(c.at ? { ox: c.at.x, oy: c.at.y } : neighborOrigin(c.dir, c.offset, cur.width, cur.height, width, height)), width, height }, at)
  }))
  return left.splice(steps.indexOf(Math.min(...steps)), 1)[0]
}

const pause = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms))

// Prépare en fond ce que demandera le prochain passage de bord : pour chaque voisine, toutes ses images,
// et les cartes reliées à cette voisine (elles seront ses voisines à elle). Un morceau à la fois : le jeu reste fluide.
// Le bord le plus proche du joueur d'abord : une carte DS jamais vue se dessine en 1 à 4 s, et le joueur restait bloqué au
// bord pendant qu'on préparait l'autre bout de la carte.
let prefetchSeq = 0
// `warm` : envoie à la carte graphique une image de décor (cell = taille des images d'une planche animée, 0 = image entière).
export async function prefetchAround(cur: MapData, warm?: (img: HTMLImageElement, cell: number) => void, player?: () => Spawn | null): Promise<void> {
  const seq = ++prefetchSeq
  const alive = (): boolean => seq === prefetchSeq // une nouvelle carte annule l'ancien préchargement
  const left = [...cur.connections]
  while (left.length) {
    const c = await takeNearest(cur, left, player?.() ?? null)
    if (!alive()) return
    try {
      const r = await getMapCached(c.group, c.index)
      if (r.status !== 'ok') continue
      for (const b64 of mapImages(r.map)) {
        if (!alive()) return
        await decodeCached(b64).catch(() => null)
        await pause()
      }
      const border = r.map.borderPngBase64 ? await decodeCached(r.map.borderPngBase64).catch(() => null) : null
      if (!alive()) return
      if (border) warm?.(border, 0)
      for (const c2 of r.map.connections) {
        if (!alive()) return
        const r2 = await getMapCached(c2.group, c2.index)
        if (r2.status !== 'ok') continue
        for (const [b64, cell] of [[r2.map.pngBase64, 0], [r2.map.topPngBase64, 0], [r2.map.anim?.pngBase64, 16]] as const) {
          const img = b64 ? await decodeCached(b64).catch(() => null) : null
          if (!alive()) return
          if (img) warm?.(img, cell)
          await pause(warm ? 20 : 0) // une image envoyée par image affichée
        }
      }
    } catch {
      // carte illisible : on la chargera (ou pas) au moment du passage
    }
  }
}
