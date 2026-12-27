// Place de cette page dans le mode 2J scindé (null = jeu normal), donnée par l'application et partagée par la manette, le son et le cadre.
import type { TwinState } from '@shared/twin'
import { audio } from '../audio'
import { isTextField } from '../input/inputReset'
import { getTwin, setTwin } from './twinState'

function set(next: TwinState | null): void {
  setTwin(next)
  audio.setMusicOn(next?.music ?? true)
}

let writing = false
// Écrire son nom ou un message : le clavier reste ici, même s'il appartient à l'autre joueur.
function watchWriting(): void {
  const now = document.activeElement !== null && isTextField(document.activeElement)
  if (now === writing || !getTwin()) return
  writing = now
  window.api.twinTyping(now)
}

export function initTwin(): void {
  window.api.onTwin(set)
  void window.api.getTwin().then((s) => s && set(s), () => undefined)
  document.addEventListener('focusin', watchWriting)
  document.addEventListener('focusout', () => setTimeout(watchWriting, 0)) // après le passage au champ suivant
}
