// Panneaux des records des cinq bâtiments de la Zone de Combat (Platine et HeartGold).
export type DsRecordsAsk =
  | { op: 'recordsview'; mode: number; facility: number; species: number } // lignes à montrer
  | { op: 'recordsmons'; letters: number } // Hall : créatures ayant un record, pour un groupe de lettres (-1 : toutes)

// Numéros des bâtiments dans le script des panneaux
export const RECORD_BUILDINGS: Record<number, 'tower' | 'factory' | 'castle' | 'hall' | 'arcade'> = { 1: 'tower', 2: 'factory', 4: 'castle', 5: 'hall', 6: 'arcade' }
export const RECORD_LETTERS = ['ABC', 'DEF', 'GHI', 'JKL', 'MNO', 'PQR', 'STU', 'VWX', 'YZ']
export const NO_PICK = 0xfffe // « retour » des menus du jeu
