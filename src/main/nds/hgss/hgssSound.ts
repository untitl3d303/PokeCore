// Règles du son de HeartGold (Johto puis Kanto) : musique d'une zone, rencontre, combat, victoire.
// Les tables sont lues dans la ROM (hgssMusic) ; ce fichier ne garde que la façon de s'en servir.
import { isGen4Night } from '../../../shared/gen4Songs'
import { JOHTO_BGM, JOHTO_KANTO_BATTLE, JOHTO_WIN } from '../../../shared/johtoSongs'
import { sinnohFlag } from '../../../shared/sinnohFlags'
import { readZoneHeaders } from '../gen4/gen4Maps'
import type { Gen4MusicTables } from '../gen4/gen4SoundTable'
import type { NdsRom } from '../ndsRom'
import { hgssKantoZones } from './hgssMaps'
import { readHgssMusicTables } from './hgssMusic'

/** Drapeau de l'histoire qui coupe la musique de Surf. */
const NO_SURF_MUSIC = 0x99a
// Rangs de la table des combats : jusqu'au Maître, puis les rangs par défaut.
const LAST_LEADER = 20
const DOUBLE_TRAINER = 37
const DOUBLE_WILD = 38
const TRAINER = 41
const WILD = 42
const keepsInDouble = (rank: number): boolean => (rank >= 29 && rank <= 34) || rank === 43 || rank === 44

/** Les mêmes tables que Platine attend pour ouvrir l'archive son (rencontre de Johto). */
export function hgssGen4Tables(rom: NdsRom, names: readonly string[]): Gen4MusicTables {
  const t = readHgssMusicTables(rom, names)
  return {
    zones: readZoneHeaders(rom).map((z) => ({ day: z.dayMusic, night: z.nightMusic })),
    eyes: new Map([...t.eyes].map(([cls, [johto]]) => [cls, johto])),
    battle: t.battle.map((b) => b.seq)
  }
}

export interface HgssZoneAsk {
  zone: number
  hour: number
  surf?: boolean
  bike?: boolean
  special?: number // musique imposée par un script (0 : aucune)
  flags?: readonly number[] // drapeaux du moteur
}

export interface HgssMusic {
  zone(ask: HgssZoneAsk): number
  encounter(cls: number, zone: number): number
  trainer(cls: number, zone: number, double?: boolean): { battle: number; victory: number }
  wild(species: number, zone: number, double?: boolean): { battle: number; victory: number }
  /** Tout ce qui est « musique de combat » : la carte reprend sa musique après. */
  battleSongs: number[]
}

export function hgssMusic(rom: NdsRom, names: readonly string[]): HgssMusic {
  const t = readHgssMusicTables(rom, names)
  const zones = readZoneHeaders(rom)
  const kanto = hgssKantoZones(rom)
  const id = (name: string): number => names.indexOf(name)
  const night = (hour: number): boolean => isGen4Night(hour)

  const battleSeq = (rank: number, zone: number): number => {
    const seq = (t.battle[rank] ?? t.battle[TRAINER]).seq
    const other = kanto[zone] ? JOHTO_KANTO_BATTLE[names[seq]] : undefined
    return other ? id(other) : seq
  }

  return {
    zone({ zone, hour, surf, bike, special, flags = [] }) {
      const has = new Set(flags)
      if (surf && !has.has(sinnohFlag(NO_SURF_MUSIC))) return id(JOHTO_BGM.surf)
      if (special) return special
      const z = zones[zone]
      // Piste Cyclable : la zone a sa propre musique de vélo, gardée en selle
      if (bike) return z && names[z.dayMusic] === JOHTO_BGM.cyclingRoad ? z.dayMusic : id(JOHTO_BGM.bike)
      const story = t.story.find((s) => s.zone === zone && has.has(sinnohFlag(s.flag)))
      if (story) return story.seq
      return z ? (night(hour) ? z.nightMusic : z.dayMusic) : -1
    },
    encounter: (cls, zone) => t.eyes.get(cls)?.[kanto[zone] ? 1 : 0] ?? id(JOHTO_BGM.eyesDefault),
    trainer(cls, zone, double) {
      let rank = t.classes.get(cls) ?? TRAINER
      const victory = id(rank <= LAST_LEADER ? JOHTO_WIN.leader : JOHTO_WIN.trainer)
      if (double && !keepsInDouble(rank)) rank = DOUBLE_TRAINER
      return { battle: battleSeq(rank, zone), victory }
    },
    wild(species, zone, double) {
      let rank = t.species.get(species) ?? WILD
      if (double && rank >= WILD) rank = DOUBLE_WILD
      return { battle: battleSeq(rank, zone), victory: id(JOHTO_WIN.wild) }
    },
    battleSongs: [
      ...new Set([
        ...t.battle.map((b) => b.seq), ...Object.values(JOHTO_KANTO_BATTLE).map(id),
        ...[...t.eyes.values()].flat(), ...Object.values(JOHTO_WIN).map(id)
      ])
    ]
  }
}
