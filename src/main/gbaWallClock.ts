import { decompressLz77 } from '@shared/lz77'
import { thumbCalls, romLiterals, type ThumbCall } from '@shared/romScan'
import { specialFromEmerald } from '@shared/specialMap'
import { WALLCLOCK_EM, type WallClockMeta } from '@shared/wallClock'
import type { Reader } from './gbaMaps'
import { engineOf } from './gbaMaps'
import { specialFunc } from './romSpecialScan'
import { textAt } from './gbaOakIntro'
import { encodePngRgba } from './pngRgba'
import { BASE, SCREEN_H, SCREEN_W, colors, drawBg, drawSprite, isData, isRom, isThumb, readTemplate } from './gbaSpriteKit'

// Horloge murale de la chambre (Émeraude) : cadran, aiguilles, textes, lus dans la ROM du joueur à partir des
// deux specials du script (StartWallClock = 157 : régler, Special_ViewWallClock = 158 : regarder), numéros vérifiés
// dans la table gSpecials des ROM FR et USA. Chaque special passe la main à un écran (SetMainCallback2) :
// - écran : 1er appel = chargement commun (décor LZ vers la VRAM, palettes garçon / fille, feuille des aiguilles),
//   2e appel = sa grille de tuiles (LZ), puis les aiguilles (CreateSprite x=120 y=80) et le libellé du bouton ;
// - réglage : la tâche de l'écran mène (pointeurs de tâches) à la question « Est-ce la bonne heure ? ».
// Vérifié (ROM FR) : écrans 0x8134638 / 0x8134788, chargement 0x813440C, décor 0x8DCC224, grilles 0x8DCC810 / 0x8DCCAD0.

export interface WallClockData {
  meta: WallClockMeta
  files: { name: string; data: Buffer }[]
}

// Fonction d'écran donnée à SetMainCallback2 par un special : 1er pointeur de code passé en r0.
function screenOf(r: Reader, special: number): number | null {
  const f = specialFunc(r, specialFromEmerald(special))
  if (f === null) return null
  const c = thumbCalls(r.rom, BASE + f, 40).calls.find((k) => isThumb(r, k.args[0]))
  return c ? (c.args[0] as number) : null
}

const textArg = (r: Reader, calls: ThumbCall[]): string | null => {
  for (const c of calls) {
    const t = isRom(r, c.args[2]) ? textAt(r, c.args[2]) : null // texte : adresse paire ou impaire
    if (t) return t
  }
  return null
}

// Question du réglage : on suit les tâches (pointeurs de code du pool) depuis celle créée par l'écran.
function questionFrom(r: Reader, task: number): string | null {
  let f = task
  for (let d = 0; d < 5; d++) {
    const t = textArg(r, thumbCalls(r.rom, f).calls)
    if (t) return t
    const next = romLiterals(r.rom, f, 300).find((v) => isThumb(r, v) && v !== f && Math.abs(v - f) < 0x1000)
    if (next === undefined) return null
    f = next
  }
  return null
}

export function extractWallClock(r: Reader): WallClockData | null {
  if (engineOf(r) !== 'emerald') return null
  const start = screenOf(r, WALLCLOCK_EM.start)
  const view = screenOf(r, WALLCLOCK_EM.view)
  if (!start || !view) return null
  const sc = thumbCalls(r.rom, start).calls
  const vc = thumbCalls(r.rom, view).calls
  if (sc.length < 3 || vc.length < 3 || sc[0].target !== vc[0].target) return null
  const startMap = sc[1].args[0]
  const viewMap = vc[1].args[0]
  if (!isData(r, startMap) || !isData(r, viewMap)) return null

  // chargement commun : décor, palettes du décor, feuille et palettes des aiguilles
  const load = thumbCalls(r.rom, sc[0].target).calls
  const gfx = load.find((c) => isData(r, c.args[0]) && c.args[1] === 0x06000000)
  const sheetRef = load.map((c) => c.args[0]).find((v) => isData(r, v) && r.isPtr(r.u32(r.off(v))) && r.u16(r.off(v) + 4) === 0x2000)
  if (!gfx || sheetRef === undefined || sheetRef === null) return null
  const tileTag = r.u16(r.off(sheetRef) + 6)

  // aiguilles : gabarits passés à CreateSprite(gabarit, 120, 80)
  const templates = sc.filter((c) => c.args[1] === 120 && c.args[2] === 80 && isData(r, c.args[0])).map((c) => readTemplate(r, c.args[0] as number))
  if (templates.length !== 4 || templates.some((t) => !t || t.tileTag !== tileTag)) return null
  const [minute, hour, pm, am] = templates as NonNullable<(typeof templates)[number]>[]

  // palettes de sprites (liste { données, étiquette } finie par 0) : celle des gabarits = garçon, l'autre = fille
  let boy: number | null = null
  let girl: number | null = null
  for (const c of load) {
    const p = c.args[0]
    if (!isData(r, p) || !r.isPtr(r.u32(r.off(p)))) continue
    const list: { data: number; tag: number }[] = []
    for (let o = r.off(p); r.u32(o) !== 0 && list.length < 4; o += 8) list.push({ data: r.u32(o), tag: r.u16(o + 4) })
    const mine = list.find((e) => e.tag === minute.palTag)
    if (list.length === 2 && mine && r.isPtr(list[0].data) && r.isPtr(list[1].data)) {
      boy = mine.data
      girl = list.find((e) => e !== mine)!.data
    }
  }
  if (boy === null || girl === null) return null

  // position des aiguilles : table (x, y) par degré lue par la fonction de mouvement de l'aiguille des minutes
  let coords: [number, number][] | null = null
  for (const v of romLiterals(r.rom, minute.callback, 60)) {
    if (!isData(r, v)) continue
    const o = r.off(v)
    const list = Array.from({ length: 360 }, (_, i): [number, number] => [(r.u8(o + i * 2) << 24) >> 24, (r.u8(o + i * 2 + 1) << 24) >> 24])
    if (list.every(([x, y]) => Math.abs(Math.hypot(x, y) - 24) < 3)) coords = list
  }
  if (!coords) return null

  const task = sc.find((c) => isThumb(r, c.args[0]) && c.args[1] === 0)
  const question = task ? questionFrom(r, task.args[0] as number) : null
  const confirm = textArg(r, sc)
  const cancel = textArg(r, vc)
  if (!question || !confirm || !cancel) return null
  // libellé du bouton : petite palette chargée en banque 12 (r1 = 12 x 16)
  const prompt = load.find((c) => isData(r, c.args[0]) && c.args[1] === 12 * 16)
  if (!prompt) return null
  const css = (c: number): string => `rgb(${Math.round(((c & 31) * 255) / 31)},${Math.round((((c >> 5) & 31) * 255) / 31)},${Math.round((((c >> 10) & 31) * 255) / 31)})`
  const promptPal = colors(r, prompt.args[0] as number)

  const tiles = decompressLz77(r.rom, r.off(gfx.args[0] as number))
  const sheet = decompressLz77(r.rom, r.off(r.u32(r.off(sheetRef))))
  const files: { name: string; data: Buffer }[] = []
  const pals = [colors(r, boy), colors(r, girl)]
  for (const [name, map] of [
    ['start', startMap],
    ['view', viewMap]
  ] as const) {
    const m = decompressLz77(r.rom, r.off(map))
    pals.forEach((pal, g) => files.push({ name: `wallclock-${name}-${g}.png`, data: encodePngRgba(SCREEN_W, SCREEN_H, drawBg(tiles, m, pal)) }))
  }
  // aiguilles côte à côte : minute, heure (64x64), AM, PM (16x16) ; palette des gabarits (garçon)
  const parts = [minute, hour, am, pm]
  const W = parts.reduce((s, p) => s + p.w, 0)
  const H = Math.max(...parts.map((p) => p.h))
  const strip = Buffer.alloc(W * H * 4)
  let x = 0
  const hands: WallClockMeta['hands'] = { minute: { x: 0, w: 0, h: 0 }, hour: { x: 0, w: 0, h: 0 }, am: { x: 0, w: 0, h: 0 }, pm: { x: 0, w: 0, h: 0 } }
  ;(['minute', 'hour', 'am', 'pm'] as const).forEach((k, i) => {
    const p = parts[i]
    drawSprite(strip, W, x, sheet, p.tile, p.w, p.h, pals[0])
    hands[k] = { x, w: p.w, h: p.h }
    x += p.w
  })
  files.push({ name: 'wallclock-hands.png', data: encodePngRgba(W, H, strip) })
  return {
    meta: { coords, texts: { question, confirm, cancel }, hands, backdrop: [css(pals[0][0]), css(pals[1][0])], label: { fg: css(promptPal[2]), shadow: css(promptPal[3]) } },
    files
  }
}
