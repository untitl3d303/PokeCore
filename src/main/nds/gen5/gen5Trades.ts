// Échanges avec des habitants (5e génération) : une fiche de 27 mots de 32 bits par échange.
import type { NdsRom } from '../ndsRom'
import { readText } from '../ndsText'

const OFFERS = 'a/1/6/3'
const TEXTS = 'a/0/0/2'
const NAMES = 37 // surnom puis dresseur d'origine, deux lignes par échange
const SIZE = 108
const RANDOM = 0xff

const orRandom = (v: number): number | null => (v === RANDOM ? null : v)

export interface Gen5Trade {
  id: number
  species: number
  form: number
  level: number
  ivs: (number | null)[] // PV, attaque, défense, vitesse, attaque spéciale, défense spéciale ; null = au hasard
  abilitySlot: number // 2 = talent caché
  nature: number | null
  gender: number | null // 0 mâle, 1 femelle, 2 sans ; null = au hasard
  trainerId: number
  item: number // numéro d'objet de la ROM, 0 = aucun
  trainerGender: number
  wanted: { species: number; gender: number } // sexe demandé : 0 mâle, 1 femelle, 2 peu importe
  nickname: string
  trainer: string
}

export function parseGen5Trade(id: number, b: Buffer, names: string[]): Gen5Trade {
  if (b.length !== SIZE || b.readUInt32LE(0) !== id) throw new Error(`échange ${id} illisible`)
  const u = (i: number): number => b.readUInt32LE(i * 4)
  return {
    id,
    species: u(1),
    form: u(2),
    level: u(3),
    ivs: [4, 5, 6, 7, 8, 9].map((i) => orRandom(u(i))),
    abilitySlot: u(10),
    nature: orRandom(u(11)),
    gender: orRandom(u(12)),
    trainerId: u(13),
    item: u(19),
    trainerGender: u(20),
    wanted: { species: u(23), gender: u(24) },
    nickname: names[u(25)] ?? '',
    trainer: names[u(26)] ?? ''
  }
}

export function readGen5Trades(rom: NdsRom): Gen5Trade[] {
  const offers = rom.narc(OFFERS)
  const names = readText(rom.narc(TEXTS)[NAMES])
  if (names.length < offers.length * 2) throw new Error(`noms des échanges : ${names.length} lignes pour ${offers.length} échanges`)
  return offers.map((b, i) => parseGen5Trade(i, b, names))
}
