// Effets sous les pieds de Sinnoh : images de l'archive des effets de terrain de Platine, retrouvées par le nom de leur
// texture, recadrées aux tailles attendues par la scène (mêmes numéros d'objets que sur GBA). Cadences des séquences
// choisies ici (celles de la DS sont des animations de modèle, non lues).
import { encodePngRgba } from '../../pngRgba'
import { parseTex0, type Tex0 } from '@shared/ds3d/tex0'
import { FXO, GRASS_DISGUISE, SNOW_PRINTS, SNOW_TRACKS, type StepFxFrame, type StepFxMeta } from '@shared/stepFxRules'
import { unpacked, type NdsRom } from '../ndsRom'

const ARCHIVE = 'data/mmodel/fldeff.narc'

interface Image {
  w: number
  h: number
  px: Uint8Array
}

// Textures d'une famille (« nom.1 », « nom.2 »... ou « nom »), chacune avec sa palette ; premier fichier qui l'a.
function family(files: Buffer[], name: string): Image[] {
  for (const raw of files) {
    const b = unpacked(raw)
    const at = b.indexOf('TEX0')
    if (at < 0 || b.indexOf(name) < 0) continue
    let tex: Tex0
    try {
      tex = parseTex0(b, at)
    } catch {
      continue
    }
    const out: Image[] = []
    tex.textures.forEach((t, k) => {
      if (t.name !== name && !t.name.startsWith(`${name}.`)) return
      const px = tex.decode(k, Math.min(k, tex.palettes.length - 1))
      if (px) out.push({ w: t.w, h: t.h, px })
    })
    if (out.length) return out
  }
  return []
}

// Recadre toutes les images en w x h : centrées en largeur sur ce qui est dessiné ; en hauteur, bas du dessin en bas
// de l'image (`middle` : centrées).
function crop(images: Image[], w: number, h: number, middle = false, alpha = 255): Image[] {
  let x0 = 1e9
  let y0 = 1e9
  let x1 = -1
  let y1 = -1
  for (const i of images)
    for (let y = 0; y < i.h; y++)
      for (let x = 0; x < i.w; x++)
        if (i.px[(y * i.w + x) * 4 + 3]) {
          x0 = Math.min(x0, x)
          y0 = Math.min(y0, y)
          x1 = Math.max(x1, x)
          y1 = Math.max(y1, y)
        }
  const left = Math.round((x0 + x1 + 1 - w) / 2)
  const top = middle ? Math.round((y0 + y1 + 1 - h) / 2) : y1 + 1 - h
  return images.map((i) => {
    const px = new Uint8Array(w * h * 4)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const sx = x + left
        const sy = y + top
        if (sx < 0 || sy < 0 || sx >= i.w || sy >= i.h) continue
        const s = (sy * i.w + sx) * 4
        if (!i.px[s + 3]) continue
        px.set(i.px.subarray(s, s + 3), (y * w + x) * 4)
        px[(y * w + x) * 4 + 3] = alpha
      }
    return { w, h, px }
  })
}

const seq = (frames: number[], d: number): StepFxFrame[] => frames.map((f) => ({ f, d }))

export function sinnohStepFx(rom: NdsRom): { meta: StepFxMeta; images: Record<number, string> } {
  const files = rom.narc(ARCHIVE)
  // personnages de 32 pixels : on cache moins que sur GBA, la tête reste visible
  const meta: StepFxMeta = { sheets: {}, bikeTurns: null, longCover: 9 }
  const images: Record<number, string> = {}
  const add = (id: number, frames: Image[], anims: StepFxFrame[][]): void => {
    if (!frames.length) return
    const { w, h } = frames[0]
    const rgba = Buffer.alloc(w * frames.length * h * 4)
    frames.forEach((f, k) => {
      for (let y = 0; y < h; y++) rgba.set(f.px.subarray(y * w * 4, (y + 1) * w * 4), (y * w * frames.length + k * w) * 4)
    })
    meta.sheets[id] = { w, h, n: frames.length, anims }
    images[id] = `data:image/png;base64,${encodePngRgba(w * frames.length, h, rgba).toString('base64')}`
  }
  const all = (name: string): Image[] => family(files, name)
  const once = (id: number, name: string, w: number, h: number, d = 6, middle = false): void => {
    const f = crop(all(name), w, h, middle)
    add(id, f, [seq(f.map((_, k) => k), d)])
  }

  once(FXO.tallGrass, 'kusaeff', 16, 16, 8)
  const long = crop(all('lgrass_ani1'), 16, 16)
  add(FXO.longGrass, long, [seq([1, 0, 1, 0].map((f) => Math.min(f, long.length - 1)), 5)])
  once(FXO.jumpTallGrass, 'kusaeff', 16, 8, 8)
  once(FXO.jumpLongGrass, 'lgrass_ani1', 16, 16, 8)
  once(FXO.ripple, 'ripple', 16, 16, 9, true)
  once(FXO.dust, 'hero_kemu', 16, 8)
  const splash = crop(all('shibuki'), 16, 8)
  add(FXO.splash, splash, [seq(splash.map((_, k) => k), 4), seq(splash.map((_, k) => k), 6)])
  once(FXO.smallSplash, 'shibuki', 16, 8)
  once(FXO.bigSplash, 'shibuki', 16, 16)
  const shade = crop(all('kage'), 16, 8, true, 120)
  add(FXO.shadowM, shade, [seq([0], 1)])
  add(FXO.shadowL, shade, [seq([0], 1)])

  // traces : une image par sens (séquences 1 bas, 2 haut, 3 gauche, 4 droite)
  const feet = ['u', 'd', 'l', 'r'].flatMap((s) => crop(all(`f_mark_${s}`), 16, 16, true))
  if (feet.length === 4) {
    const anims = [1, 1, 0, 2, 3].map((f) => seq([f], 1))
    add(FXO.sandPrints, feet, anims)
    add(FXO.deepPrints, feet, anims)
  }
  const wheels = ['u', 'l'].flatMap((s) => crop(all(`c_mark_${s}`), 16, 16, true))
  if (wheels.length === 2) add(FXO.bikeTracks, wheels, [0, 0, 0, 1, 1].map((f) => seq([f], 1)))

  const snow = ['u', 'd', 'l', 'r'].flatMap((s) => crop(all(`nf_mark_${s}`), 16, 16, true))
  if (snow.length === 4) add(SNOW_PRINTS, snow, [1, 1, 0, 2, 3].map((f) => seq([f], 1)))
  const sled = ['u', 'l'].flatMap((s) => crop(all(`nc_mark_${s}`), 16, 16, true))
  if (sled.length === 2) add(SNOW_TRACKS, sled, [0, 0, 0, 1, 1].map((f) => seq([f], 1)))

  // dresseurs cachés : une butte (neige, sable, roche, herbe), puis la fumée quand ils surgissent
  const smoke = crop(all('nin_kemu'), 16, 32)
  ;(
    [[FXO.treeDisguise, 'nin_hide_s'], [FXO.sandDisguise, 'nin_hide_b'], [FXO.rockDisguise, 'nin_hide_g'], [GRASS_DISGUISE, 'nin_hide_k']] as const
  ).forEach(([id, name]) => {
    const mound = crop(all(name), 16, 32)
    if (mound.length && smoke.length) add(id, [mound[0], ...smoke], [seq([0], 16), seq(smoke.map((_, k) => k + 1), 5)])
  })
  add(FXO.ashPuff, smoke, [seq(smoke.map((_, k) => k), 6)])
  return { meta, images }
}
