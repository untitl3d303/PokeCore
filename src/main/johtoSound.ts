// Parties de Johto : réponses au lecteur audio qui dépendent de l'endroit ou du combat (le rendu des sons et
// les cris passent par le même chemin que Platine, avec l'archive son de HeartGold).
import type { PlatineRequest } from '@shared/gen4Songs'
import { sinnohZone } from '@shared/sinnoh'
import { JOHTO_WIN } from '@shared/johtoSongs'
import type { Gen4Sound } from './nds/gen4/gen4Sound'
import { hgssMusic } from './nds/hgss/hgssSound'
import type { NdsRom } from './nds/ndsRom'

export interface JohtoDeps {
  flags: () => Promise<number[]>
  hour: () => number
  trainer: (rom: NdsRom, id: number) => { cls: number; double: boolean } | null
}

type Ask = Extract<PlatineRequest, { op: 'info' | 'map' | 'battle' | 'encounter' }>

export function createJohtoSound(deps: JohtoDeps, prepare: (s: Gen4Sound, ids: number[]) => void): (rom: NdsRom, s: Gen4Sound, req: Ask) => Promise<unknown> {
  let opened: { rom: NdsRom; music: ReturnType<typeof hgssMusic> } | null = null
  let zone = 0 // dernière zone demandée : un combat ne dit pas où il a lieu
  return async (rom, s, req) => {
    if (opened?.rom !== rom) opened = { rom, music: hgssMusic(rom, s.names) }
    const music = opened.music
    if (req.op === 'info') return { battle: music.battleSongs, game: 'hgss' }
    if (req.op === 'map') {
      zone = sinnohZone(req.group, req.index)
      const id = music.zone({ zone, hour: deps.hour(), surf: req.surf, bike: req.bike, special: req.special, flags: await deps.flags() })
      prepare(s, [id, music.wild(0, zone).battle, s.id(JOHTO_WIN.wild)])
      return id
    }
    const t = req.trainer === undefined ? null : deps.trainer(rom, req.trainer)
    if (req.op === 'encounter') {
      if (!t) return null
      const m = music.trainer(t.cls, zone, t.double)
      prepare(s, [m.battle, m.victory])
      return music.encounter(t.cls, zone)
    }
    const m = req.trainer === undefined ? music.wild(req.species ?? 0, zone) : music.trainer(t?.cls ?? 0, zone, t?.double)
    prepare(s, [m.victory])
    return m
  }
}
