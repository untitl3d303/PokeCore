import type MapScene from '../MapScene'

/** Ce que GameView prête aux scripts de Sinnoh. */
export interface HostDeps {
  silent: boolean // script joué avant l'affichage de la carte : ne rien montrer ni attendre
  scene: () => MapScene | null
  here: () => { group: number; index: number } | null
  from?: () => { group: number; index: number } | null // carte d'où l'on vient
  lift?: () => { group: number; map: number } | null // sortie actuelle de l'ascenseur
  ground?: () => boolean // cette carte avait une autre porte que celle prise (rez-de-chaussée d'un ascenseur)
  message: (text: string) => Promise<void>
  choose: (options: string[], cancelable: boolean) => Promise<number>
  field?: FieldHostDeps
  fight: (id: number, defeat?: string) => Promise<unknown> // combat de dresseur sans retour au Centre après une défaite
  ask?: (text: string) => Promise<boolean> // question Oui / Non
  pickParty?: (exclude: number[], hint: string) => Promise<number> // écran Équipe : case choisie, -1 si annulé
  nickname: (slot: number) => Promise<unknown>
  openPc?: () => void // PC de stockage
  bagPick?: (pocket: number) => Promise<number | null> // le vrai Sac, bloqué sur une poche (baie à cuisiner)
  save?: () => Promise<unknown> // sauvegarde normale de la partie
  /** La mallette des trois Balls ; null = pas d'images, la liste de noms prend le relais. */
  starterCase?: () => Promise<number | null>
  /** La machine aux trois Balls de Johto : place choisie (0 à 2), null sans écran. */
  johtoStarterCase?: () => Promise<number | null>
  askName?: (title: string, initial: string) => Promise<string | null> // saisie d'un nom ; null = gardé
  chat?: (request: import('@shared/easyChat').ChatRequest) => Promise<number[] | null> // mots choisis
  demo: () => Promise<unknown> // démonstration de capture par le compagnon
}

export interface FieldHostDeps {
  used: (kind: number) => void
  band: (slot: number) => Promise<unknown>
  flash: () => void
  flashOn: () => boolean
  defog: () => void
  onBike: () => boolean
  gym: (kind: number, arg: number) => Promise<void> | void // fini quand la main revient au joueur
  setBike: (on: boolean) => void
}

/** Réponse à `host.ds(op, args)` ; null = pas de ce sujet. */
export type HostPart = (op: string, args: unknown[], d: HostDeps) => Promise<number> | number | null
