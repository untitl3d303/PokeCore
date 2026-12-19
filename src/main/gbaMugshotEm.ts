import type { Reader } from './gbaMaps'
import { fnOff, isFn, ldrValue, palOk, renderMugshots, type MugshotOut } from './gbaMugshot'

// Émeraude : mêmes bandes que Rouge Feu, mais les palettes sont deux tableaux (5 adversaires, puis 2 joueurs) dont
// les palettes ne se suivent pas. Chemin : tables d'échelles (0x200 0x200 0x200 0x200 0x1B0 0x1B0 0x1A0 0x1A0 0x188 0x188,
// suivie des positions) -> juste avant : les 5 images de dresseur puis la table des étapes (10 fonctions) ; la 2e étape
// (préparation des graphismes) charge cases, carte et les deux tableaux de palettes.
const SCALES = [0x200, 0x200, 0x200, 0x200, 0x1b0, 0x1b0, 0x1a0, 0x1a0, 0x188, 0x188]
const STEPS = 10
const PLAYER_PICS: [number, number] = [71, 72] // images de face de Brice et Flora (numéros d'images de dresseurs)

export function extractMugshotsEm(r: Reader): MugshotOut | null {
  const s16 = (o: number): number => (r.u16(o) << 16) >> 16
  for (let at = 8; at + 40 <= r.rom.length; at += 2) {
    if (!SCALES.every((v, i) => r.u16(at + i * 2) === v)) continue
    const picsAt = at - 6
    const stepsAt = picsAt - STEPS * 4
    if (stepsAt < 0 || picsAt & 3) continue
    let ok = true
    for (let i = 0; i < STEPS && ok; i++) ok = isFn(r, r.u32(stepsAt + i * 4))
    if (!ok) continue
    const coordsAt = at + 20
    const pics = [0, 1, 2, 3, 4].map((i) => r.u8(picsAt + i))
    const coords: [number, number][] = [0, 1, 2, 3, 4].map((i) => [s16(coordsAt + i * 4), s16(coordsAt + i * 4 + 2)])
    const scales: [number, number][] = [0, 1, 2, 3, 4].map((i) => [s16(at + i * 4), s16(at + i * 4 + 2)])
    // étape « préparation » : cases (ldr + mov r2,#N), carte, puis tableaux de palettes (ldr de tableaux de pointeurs)
    const fn = fnOff(r.u32(stepsAt + 4))
    let tiles: number | null = null
    let tileHalfs = 0
    let map: number | null = null
    const palTabs: number[] = []
    for (let pc = fn; pc < fn + 0x80; pc += 2) {
      const v = ldrValue(r, pc)
      if (v === null || !r.isPtr(v) || v & 1) continue
      const o = r.off(v)
      let count = 0
      for (let k = 2; k <= 6; k += 2) if ((r.u16(pc + k) & 0xff00) === 0x2200) count = r.u16(pc + k) & 0xff
      const p0 = r.u32(o)
      const p1 = r.u32(o + 4)
      if (r.isPtr(p0) && r.isPtr(p1) && !(p0 & 3) && palOk(r, r.off(p0)) && palOk(r, r.off(p1))) palTabs.push(o)
      else if (count && tiles === null) {
        tiles = o
        tileHalfs = count
      } else if (!count && map === null) map = o
    }
    if (tiles === null || map === null || palTabs.length < 2) continue
    const palOffs: number[] = []
    for (let i = 0; i < 5; i++) palOffs.push(r.off(r.u32(palTabs[0] + i * 4)))
    for (let i = 0; i < 2; i++) palOffs.push(r.off(r.u32(palTabs[1] + i * 4)))
    if (!palOffs.every((p) => palOk(r, p))) continue
    // son : « mov r0,#N » puis bl, dans l'étape qui lance l'adversaire
    let se: number | null = null
    const slide = r.u32(stepsAt + 3 * 4)
    const sf = fnOff(slide)
    for (let pc = sf; pc < sf + 0x80 && se === null; pc += 2) {
      const ins = r.u16(pc)
      if ((ins & 0xff00) === 0x2000 && (r.u16(pc + 2) & 0xf800) === 0xf000 && (ins & 0xff) > 0) se = ins & 0xff
    }
    return renderMugshots(r, { palOffs, tiles, tileHalfs, map, playerPics: PLAYER_PICS, meta: { pics, coords, scales, playerPics: PLAYER_PICS, se, byPic: true } })
  }
  return null
}
