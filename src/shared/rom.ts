import { tr } from './lang/tr'
import { trRecord } from './trLazy'
import type { Region } from './game'

export type RomGameId = 'firered' | 'emerald' | 'platinum' | 'heartgold' | 'white2'

export interface RomSupport {
  game: RomGameId
  gameName: string
  region: Region
}

export interface RomInfo extends RomSupport {
  title: string
  gameCode: string
  version: number
  sha1: string
  fileName: string
  sizeBytes: number
}

// État d'une ROM retenue : présente et identique, fichier disparu, ou fichier modifié (empreinte différente).
export type RomStatus = 'ok' | 'missing' | 'changed'

export interface RomEntry {
  region: Region
  path: string
  info: RomInfo
  status: RomStatus
}

export const ROM_STATUS_LABEL = trRecord(
  { ok: 'Valide', missing: 'Fichier introuvable', changed: 'Fichier modifié' },
  { ok: 'Valid', missing: 'File not found', changed: 'File modified' }
) as Record<RomStatus, string>

// Langue d'après la dernière lettre du code de jeu (BPRF -> F = français).
const LANGS: Record<string, [string, string]> = { E: ['Anglais (USA)', 'English (USA)'], O: ['Anglais (USA, Europe)', 'English (USA, Europe)'], F: ['Français', 'French'], D: ['Allemand', 'German'], S: ['Espagnol', 'Spanish'], I: ['Italien', 'Italian'], J: ['Japonais', 'Japanese'] }
export function romLanguage(gameCode: string): string {
  const l = LANGS[gameCode.slice(3, 4)]
  return l ? tr(l[0], l[1]) : tr('Inconnue', 'Unknown')
}

export type RomImportResult =
  | { status: 'ok'; rom: RomInfo; extra?: string }
  | { status: 'ds'; title: string } // ROM DS facultative (voir dsRom.ts)
  | { status: '3ds'; title: string } // ROM 3DS facultative (voir ultraRom.ts)
  | { status: 'canceled' }
  | { status: 'error'; message: string }

export const GBA_HEADER_SIZE = 0xc0
export const GBA_ROM_SIZE = 16 * 1024 * 1024

const SUPPORTED: Record<string, RomSupport> = {
  BPRE: { game: 'firered', gameName: 'Rouge Feu (USA)', region: 'kanto' },
  BPRF: { game: 'firered', gameName: 'Rouge Feu (FR)', region: 'kanto' },
  // Vert Feuille : même moteur que Rouge Feu (game 'firered') ; seules les données changent (sauvages, échanges, noms...).
  BPGE: { game: 'firered', gameName: 'Vert Feuille (USA)', region: 'kanto' },
  BPGF: { game: 'firered', gameName: 'Vert Feuille (FR)', region: 'kanto' },
  BPEE: { game: 'emerald', gameName: 'Émeraude (USA)', region: 'hoenn' },
  BPEF: { game: 'emerald', gameName: 'Émeraude (FR)', region: 'hoenn' }
}

// Nom affiché d'une ROM dans la langue de l'interface (gameName, sauvegardé, reste en français).
const GAME_NAME_EN: Record<string, string> = {
  BPRE: 'FireRed (USA)',
  BPRF: 'FireRed (FR)',
  BPGE: 'LeafGreen (USA)',
  BPGF: 'LeafGreen (FR)',
  BPEE: 'Emerald (USA)',
  BPEF: 'Emerald (FR)',
  CPUF: 'Platinum (FR)',
  IPKF: 'HeartGold (FR)',
  IRDF: 'White 2 (FR)',
  CPUE: 'Platinum (EN)',
  IPKE: 'HeartGold (EN)',
  IPGF: 'SoulSilver (FR)',
  IPGE: 'SoulSilver (EN)',
  IRDO: 'White 2 (EN)'
}
export function romTitle(info: { gameCode: string; gameName: string }): string {
  return tr(info.gameName, GAME_NAME_EN[info.gameCode] ?? info.gameName)
}

// Nom (en français) d'une ROM DS d'après la dernière lettre de son code : française, anglaise, ou autre.
const edition = (name: string, code: string): string => (code.endsWith('F') ? `${name} (FR)` : /[EO]$/.test(code) ? `${name} (EN)` : name)

// ROM DS de Sinnoh : code de jeu CPU + langue. Les autres langues ne passent que si les lecteurs les lisent (romCheck).
export const PLATINUM_PREFIX = 'CPU'
export const isPlatinumCode = (code: string): boolean => code.length === 4 && code.startsWith(PLATINUM_PREFIX)
export const platinumSupport = (code: string): RomSupport => ({ game: 'platinum', gameName: edition('Platine', code), region: 'sinnoh' })

/** ROM DS qui donne une région (Sinnoh ou Johto) : les autres ROM DS sont facultatives. */
export const isGen4Code = (code: string): boolean => isPlatinumCode(code) || isHeartGoldCode(code)

// ROM DS de Johto : code de jeu IPK (HeartGold) ou IPG (SoulSilver) + langue. Même région, même moteur.
export const isHeartGoldCode = (code: string): boolean => code.length === 4 && /^IP[KG]/.test(code)
export const isSoulSilverCode = (code: string): boolean => code.startsWith('IPG')
export const heartGoldSupport = (code: string): RomSupport => ({ game: 'heartgold', gameName: edition(isSoulSilverCode(code) ? 'SoulSilver' : 'HeartGold', code), region: 'johto' })

// ROM DS d'Unys : Blanche 2, code de jeu IRD + langue (la même ROM sert aux images et aux combats de tous les jeux).
export const isWhite2Code = (code: string): boolean => code.length === 4 && code.startsWith('IRD')
export const white2Support = (code: string): RomSupport => ({ game: 'white2', gameName: edition('Blanc 2', code), region: 'unys' })

export type HeaderParse =
  | { ok: true; title: string; gameCode: string; version: number; support: RomSupport }
  | { ok: false; error: string }

function readAscii(data: Uint8Array, start: number, length: number): string {
  let text = ''
  for (let i = start; i < start + length; i++) {
    if (data[i] === 0) break
    text += String.fromCharCode(data[i])
  }
  return text
}

function headerChecksumOk(data: Uint8Array): boolean {
  let chk = 0
  for (let i = 0xa0; i <= 0xbc; i++) chk -= data[i]
  chk = (chk - 0x19) & 0xff
  return chk === data[0xbd]
}

export function parseRomHeader(data: Uint8Array): HeaderParse {
  if (data.length < GBA_HEADER_SIZE) {
    return { ok: false, error: tr('Fichier trop petit pour être une ROM GBA.', 'File too small to be a GBA ROM.') }
  }
  if (data[0xb2] !== 0x96) {
    return { ok: false, error: tr("Ce fichier n'est pas une ROM GBA valide.", 'This file is not a valid GBA ROM.') }
  }
  if (!headerChecksumOk(data)) {
    return { ok: false, error: tr('En-tête de la ROM corrompu (somme de contrôle incorrecte).', 'ROM header is corrupted (incorrect checksum).') }
  }
  const gameCode = readAscii(data, 0xac, 4)
  const support = SUPPORTED[gameCode]
  if (!support) {
    return {
      ok: false,
      error: tr(`Jeu non supporté (code ${gameCode}). Acceptés : Rouge Feu USA/FR (BPRE, BPRF), Vert Feuille USA/FR (BPGE, BPGF) et Émeraude USA/FR (BPEE, BPEF).`, `Unsupported game (code ${gameCode}). Accepted: FireRed USA/FR (BPRE, BPRF), LeafGreen USA/FR (BPGE, BPGF) and Emerald USA/FR (BPEE, BPEF).`)
    }
  }
  return { ok: true, title: readAscii(data, 0xa0, 12), gameCode, version: data[0xbc], support }
}
