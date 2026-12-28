// Commandes de script DS rangées par sujet : chaque sujet traduit les siennes en instructions du moteur.
import type { IrInstr } from '../../../../shared/scriptIr'
import type { Command } from '../gen4Scripts'
import type { Gen4Items } from '../gen4Items'

export interface TranslateCtx {
  c: Command
  a: number[] // arguments bruts
  buf: Buffer // fichier de scripts
  file: number
  bank: number // banque de texte de ce script
  common: boolean // script commun (appelé par un autre)
  zone: number
  v: (i: number) => number // argument i, variable renumérotée ou valeur telle quelle
  isVar: (i: number) => boolean
  push: (...ins: IrInstr[]) => undefined
  text: (bank: number, i: number) => number // pointeur de texte
  jump: () => number // bloc visé par la commande
  external: (scriptId: number) => number | null // script commun par son numéro
  origin: (zone: number) => { x: number; z: number } // coin haut-gauche de la zone dans sa matrice (cases)
  items: () => (Gen4Items & { placeOf: (zone: number) => number | null }) | undefined
  stdMsg?: () => number[] // HeartGold : banques de texte communes, par rang
  version?: number // HeartGold : 7, SoulSilver : 8
  friendPair?: (bank: number, boy: number, girl: number) => boolean // HeartGold : phrases qui changent avec l'ami
  phoneRow?: (contact: number) => number[] | null // HeartGold : équipes de revanche d'un numéro
  movement: () => number | null // liste de mouvements de cette commande (applymovement), ou null
}

/** undefined = traduite, on continue ; 'end' = le flux finit là ; 'stop' = pas faisable ; null = pas de ce sujet. */
export type Translate = (t: TranslateCtx) => 'end' | 'stop' | undefined | null
