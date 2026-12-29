import { ipcMain } from 'electron'
import { GEN7_PLAYABLE } from '@shared/gen7Gate'
import { SOUND7_IPC } from '@shared/n3ds/sound'
import { readdirSync } from 'fs'
import { dirname, join } from 'path'
import { cryLabels, cryOrder, findXyNames, loadCry } from './cries'
import { decodeBcstm } from './bcstm'
import { locateUltraSun } from './dexRom'
import { openGarc, type Garc } from './garc'
import { openRom3ds, type Rom3ds } from './rom'
import { openSfx, type Sfx, type SfxBank } from './sfx'
import { ultraRom } from './ultraStore'

const MUSIC = /^data\/sound\/(bgm_[a-z0-9_]+)\.dspadpcm\.bcstm$/i

let opened: { rom: Rom3ds; cries?: { sounds: Garc; order: string[]; xy: number[] | null }; sfx?: SfxBank; rendered: Map<number, Sfx | null> } | null = null

function current(): typeof opened {
  const rom = ultraRom()
  if (!rom) return null
  if (opened?.rom !== rom) opened = { rom, rendered: new Map() } // ROM changée : tout est relu
  return opened
}

/** la table des noms de cris 650 à 721, lue dans X ou Y rangé à côté d'Ultra-Soleil */
function xyNames(ultraSun: string): number[] | null {
  try {
    const xy = new RegExp('^Poke' + 'mon [XY] .*[.]3ds$', 'i') // nom des fichiers X et Y
    const file = readdirSync(dirname(ultraSun)).find((f) => xy.test(f))
    return file ? findXyNames(openRom3ds(join(dirname(ultraSun), file)).code()) : null
  } catch {
    return null
  }
}

/** cri d'Ultra-Soleil ; null sans la ROM ou si l'espèce n'en a pas de prouvé (muet) */
export function cry7(species: number, form = 0): ReturnType<typeof loadCry> {
  const o = current()
  if (!o) return null
  if (!o.cries) {
    const sounds = openGarc(o.rom, 'a/0/7/3')
    o.cries = { sounds, order: cryOrder(cryLabels(sounds)), xy: xyNames(locateUltraSun().path!) }
  }
  return loadCry(o.cries.sounds, o.cries.order, species, form, o.cries.xy)
}

export function registerSound7Ipc(): void {
  if (!GEN7_PLAYABLE) return
  ipcMain.handle(SOUND7_IPC.cry, (_e, species: number, form: number) => cry7(species, form))
  ipcMain.handle(SOUND7_IPC.effect, (_e, sound: number | string) => {
    const o = current()
    if (!o || (typeof sound !== 'number' && typeof sound !== 'string')) return null
    if (!o.sfx) {
      const file = o.rom.file('data/sound/niji_sound.bcsar')
      o.sfx = openSfx(o.rom.read(file.offset, file.size))
    }
    const index = o.sfx.find(sound)
    if (index === null) return null
    let out = o.rendered.get(index)
    if (out === undefined) {
      try {
        out = o.sfx.render(index)
      } catch {
        out = null
      }
      o.rendered.set(index, out)
    }
    return out
  })
  ipcMain.handle(SOUND7_IPC.musicList, () => (current()?.rom.files ?? []).flatMap((f) => MUSIC.exec(f.path)?.[1] ?? []).sort())
  ipcMain.handle(SOUND7_IPC.music, (_e, name: string) => {
    const o = current()
    const file = o?.rom.files.find((f) => MUSIC.exec(f.path)?.[1] === name)
    return o && file ? decodeBcstm(o.rom.read(file.offset, file.size)) : null
  })
}
