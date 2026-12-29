// Images des monstres 650 à 807 pour les écrans en 2D : icône de la ROM, et grand portrait dessiné par la fenêtre
// d'après le modèle 3D (mémoire seulement, rien sur disque).
import { BrowserWindow, ipcMain, type WebContents } from 'electron'
import type { BattleSprites } from '../../shared/battle'
import { STILL7_IPC, STILL7_SIZE, type StillPictures, type StillRequest } from '../../shared/n3ds/still'
import { encodePngRgba } from '../pngRgba'
import { GEN7_FIRST, GEN7_LAST, gen7Data } from './gen7Data'
import { fitIcon } from './stillIcon'

export const isGen7Num = (num: number): boolean => Number.isInteger(num) && num >= GEN7_FIRST && num <= GEN7_LAST

/** lit le modèle d'une espèce (branché par dexIpc, qui tient l'index des modèles) */
let assets: (species: number, female: boolean, shiny: boolean, forme?: string) => StillRequest['assets'] | null = () => null

const cache = new Map<string, Promise<StillPictures>>()
const waiting = new Map<number, (p: StillPictures) => void>()
let next = 0
let queue: Promise<unknown> = Promise.resolve()

const NONE: StillPictures = { front: null, back: null }
const TIMEOUT = 20000

function ask(sender: WebContents, species: number, female: boolean, shiny: boolean, forme?: string): Promise<StillPictures> {
  // un seul modèle à la fois : leur lecture prend de la mémoire
  const run = queue.then(async () => {
    if (sender.isDestroyed()) return NONE
    const data = assets(species, female, shiny, forme)
    if (!data) return NONE
    // fenêtre en plein (re)chargement : une demande envoyée maintenant serait perdue et bloquerait la file
    if (sender.isLoading()) await new Promise<void>((ready) => sender.once('did-stop-loading', () => ready()))
    const id = ++next
    return new Promise<StillPictures>((resolve) => {
      const timer = setTimeout(() => done(id, NONE), TIMEOUT)
      // page rechargée pendant le dessin : la réponse n'arrivera jamais, sans attendre le délai (la file resterait bloquée)
      const reload = (): void => done(id, NONE)
      sender.once('did-start-loading', reload)
      const done = (n: number, p: StillPictures): void => {
        waiting.delete(n)
        clearTimeout(timer)
        sender.removeListener('did-start-loading', reload)
        resolve(p)
      }
      waiting.set(id, (p) => done(id, p))
      sender.send(STILL7_IPC.render, { id, assets: data } satisfies StillRequest)
    })
  })
  queue = run.catch(() => undefined)
  return run.catch((e) => {
    console.error(`image du modèle ${species} :`, e)
    return NONE
  })
}

/** `from` absent (images préparées côté jeu : concours, photos) : la fenêtre ouverte. `forme` : forme prise en combat */
export async function gen7Sprites(from: WebContents | null, species: number, shiny: boolean, female: boolean, forme?: string): Promise<BattleSprites> {
  const sender = from ?? BrowserWindow.getAllWindows()[0]?.webContents
  if (!sender) return { front: null, back: null }
  const key = `${species}:${shiny}:${female}:${forme ?? ''}`
  let p = cache.get(key)
  if (!p) cache.set(key, (p = ask(sender, species, female, shiny, forme)))
  const pictures = await p
  if (!pictures.front) cache.delete(key) // à refaire la prochaine fois
  return { front: pictures.front, back: pictures.back, frontSize: STILL7_SIZE, backSize: STILL7_SIZE }
}

const icons = new Map<string, string>()

/** icône 32x64 (deux images l'une sous l'autre), même format que celles de la GBA et de la DS */
export function gen7Icon(species: number, female = false): string | null {
  const key = `${species}:${female}`
  let url = icons.get(key)
  if (!url) {
    const data = gen7Data()
    if (!data) return null
    url = `data:image/png;base64,${encodePngRgba(32, 64, Buffer.from(fitIcon(data.icon(species, female), 64, 32))).toString('base64')}`
    icons.set(key, url)
  }
  return url
}

export function registerStillsIpc(load: typeof assets): void {
  assets = load
  ipcMain.on(STILL7_IPC.done, (_e, id: number, pictures: StillPictures) => {
    const ok = (v: unknown): string | null => (typeof v === 'string' && v.startsWith('data:image/png;base64,') ? v : null)
    waiting.get(id)?.({ front: ok(pictures?.front), back: ok(pictures?.back) })
  })
}
