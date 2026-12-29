import { useCallback, useEffect, useMemo, useState } from 'react'
import { isGen4Style, type BattleStyle } from '@shared/battleStyle'
import type { DsSe } from '@shared/dsEffect/bundle'
import type { AudioIndex } from '@shared/m4a/index'
import { M4aRom } from '@shared/m4a/rom'
import { renderSong } from '@shared/m4a/render'
import { audio } from '../audio'
import { getPlayRegion } from './neighbors'

export type ScreenStyle = Exclude<BattleStyle, 'ultra'> | undefined

/** Style à demander pour ce combat ; null tant qu'on ne le sait pas. L'Arène garde son affichage imposé. */
export function useScreenStyle(pvp: boolean, arena: boolean): { style: ScreenStyle } | null {
  const [found, setFound] = useState<{ style: ScreenStyle } | null>(arena ? { style: undefined } : null)
  useEffect(() => {
    if (arena) return
    let alive = true
    void Promise.resolve(window.api.battleStyleScreen?.(pvp) ?? null)
      .catch(() => null)
      .then((s) => alive && setFound({ style: s ?? undefined }))
    return () => {
      alive = false
    }
  }, [])
  return found
}

const PAN = 0.75
const play = (se: DsSe | null, pan: number): void => {
  if (se) audio.playPcmSe(se, { pan: pan / PAN, pitch: 0, volume: 127 })
}

// Bruitages des attaques d'un autre jeu GBA : leurs numéros désignent SA table des sons.
function gbaSounds(style: BattleStyle): (id: number) => Promise<DsSe | null> {
  let bank: Promise<{ rom: M4aRom; index: AudioIndex } | null> | null = null
  const kept = new Map<number, DsSe | null>()
  return async (id) => {
    bank ??= Promise.all([window.api.getRomBytes(style), window.api.getAudioIndex(style)]).then(([bytes, index]) => (bytes && index ? { rom: new M4aRom(bytes), index } : null))
    const b = await bank
    if (!b || id < 0 || id >= b.index.songCount) return null
    let se = kept.get(id)
    if (se !== undefined) return se
    const off = b.rom.ptr(b.index.songTable + id * 8)
    se = null
    if (off >= 0 && b.index.songTracks[id] !== 0) {
      const r = renderSong(b.rom, off, 32000)
      const ints = (f: Float32Array): Int16Array => Int16Array.from(f, (v) => Math.max(-32768, Math.min(32767, v * 32767)))
      se = { left: ints(r.left), right: ints(r.right), rate: r.sampleRate, loop: false }
    }
    kept.set(id, se)
    return se
  }
}

/** Bruitages d'une attaque GBA jouée avec le style d'un autre jeu GBA ; sinon ceux du jeu joué. */
export function useGbaStyleSe(style: ScreenStyle): (id: number, pan: number) => void {
  const other = useMemo(() => ((style === 'kanto' || style === 'hoenn') && style !== getPlayRegion() ? gbaSounds(style) : null), [style])
  return useCallback((id: number, pan: number) => void (other ? other(id).then((s) => play(s, pan)) : audio.playSe(id, pan)), [other])
}

const g4Kept = new Map<string, Promise<DsSe | null>>()

/** Bruitage d'une animation de Platine ou HeartGold jouée dans un autre jeu. */
export function playG4StyleSe(style: BattleStyle, id: number, pan: number): void {
  if (!isGen4Style(style)) return
  const key = style + id
  let se = g4Kept.get(key)
  if (!se) {
    se = window.api
      .battleStyleSound(style, id)
      .then((p) => (p ? { left: p.left, right: p.right, rate: p.rate, loop: false } : null))
      .catch(() => null)
    g4Kept.set(key, se)
  }
  void se.then((s) => play(s, pan * PAN))
}
