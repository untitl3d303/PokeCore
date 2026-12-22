import type MapScene from '../MapScene'

/** Ce que GameView prête aux scripts de Sinnoh. */
export interface HostDeps {
  silent: boolean // script joué avant l'affichage de la carte : ne rien montrer ni attendre
  scene: () => MapScene | null
  here: () => { group: number; index: number } | null
  from?: () => { group: number; index: number } | null // carte d'où l'on vient
  ground?: () => boolean // cette carte avait une autre porte que celle prise (rez-de-chaussée d'un ascenseur)
  message: (text: string) => Promise<void>
  choose: (options: string[], cancelable: boolean) => Promise<number>
  field?: FieldHostDeps
  fight: (id: number) => Promise<unknown> // combat de dresseur sans retour au Centre après une défaite
  nickname: (slot: number) => Promise<unknown>
  demo: () => Promise<unknown> // démonstration de capture par le compagnon
}

export interface FieldHostDeps {
  used: (kind: number) => void
  band: (slot: number) => Promise<unknown>
  flash: () => void
  flashOn: () => boolean
  defog: () => void
  onBike: () => boolean
  gym: (kind: number, arg: number) => void
  setBike: (on: boolean) => void
}

/** Réponse à `host.ds(op, args)` ; null = pas de ce sujet. */
export type HostPart = (op: string, args: unknown[], d: HostDeps) => Promise<number> | number | null
