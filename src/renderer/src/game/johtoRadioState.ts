// Radio de Johto : l'air en cours, gardé quand la fenêtre est fermée et coupé avec la musique de la radio.
import { radioRate, type RadioMusic } from '@shared/johtoRadio'
import { audio } from '../audio'

let music: RadioMusic | null = null
export const radioMusic = (): RadioMusic | null => music

export function setRadioMusic(next: RadioMusic | null): void {
  if (next === music) return
  music = next
  void window.api.johtoScene({ kind: 'radio', what: 'on', music }).catch(() => {}) // Zarbi et sons de Hoenn / Sinnoh
}

/** Marche et berceuse : multiplicateur des rencontres sauvages. */
export const johtoRadioRate = (): number => radioRate(music)

audio.onRadioStop = () => setRadioMusic(null)
