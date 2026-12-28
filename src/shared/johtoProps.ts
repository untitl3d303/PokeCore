// Objets animés du décor de Johto, dessinés depuis les modèles de la ROM : flèches de Jadielle, pièges et alarme du
// Repaire Rocket, plumes légendaires. Ce que le processus principal prépare pour la fenêtre.
import type { DecorPiece } from './johtoDecor'

/** Images à 30 par seconde, et leur bruit. Deux images identiques sont le même objet. */
export interface JohtoAnim { frames: DecorPiece[]; sound: number }

/** Une machine : place en pixels, drapeau qui l'arrête, images en marche (`every` trentièmes chacune) et à l'arrêt. */
export interface JohtoGenerator { x: number; y: number; flag: number; on: string[]; every: number; off: string | null }

export interface JohtoProps {
  arrows?: DecorPiece[][] // par sens de la case flèche : droite, gauche, haut, bas
  traps?: JohtoAnim[] // électrique, poison, roche
  alarm?: { pngBase64: string; sound: number } // voile rouge 256x192, ajouté à l'écran
  wing?: { phases: DecorPiece[][]; sound: number } // apparition, attente (en boucle), disparition
  generators?: JohtoGenerator[] // salle des générateurs
}
