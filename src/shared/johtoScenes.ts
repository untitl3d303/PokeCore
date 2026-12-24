// Grandes scènes animées de Johto tirées de la ROM : ce que le processus principal donne à la fenêtre.

/** Un plan de film (train, bateau) : images 256 x 192 (PNG en base64), durée de chacune, bruit du jeu joué à son début. */
export interface TrainShot { frames: string[]; frameMs: number; sound: number; soundAt?: number }

/** Images d'un effet posé sur la carte ; (x, y) = coin de l'image par rapport au point visé, en pixels. */
export interface LegendArt { frames: string[]; frameMs: number; x: number; y: number }

/** Message du mur des Ruines d'Alpha : écran 256 x 192 (PNG en data URL) et numéro du bruit. */
export interface UnownHint { image: string; sound: number }

/** Radio : ouverture du cadran, émission d'une fréquence (0 à 7) ou publicité, air en cours. */
export type JohtoRadioAsk = { kind: 'radio' } & (
  | { what: 'open'; group: number; index: number }
  | { what: 'show'; group: number; index: number; station: number; ads?: boolean; last?: number }
  | { what: 'on'; music: import('./johtoRadio').RadioMusic | null }
)

export type JohtoSceneAsk = { kind: 'train'; way: number; shot: number } | { kind: 'boat'; way: number } | { kind: 'eyes' | 'waves' | 'voltorb' } | { kind: 'puzzle' | 'unown'; n: number } | JohtoRadioAsk
