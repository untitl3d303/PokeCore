// Parc Safari : scripts et textes de la ROM, retrouvés par leur structure (aucune adresse en dur).
// - scripts : ExitSafariMode = special 206 (table gSpecials) ; les fonctions qui la suivent dans le code chargent,
//   dans l'ordre, les scripts « temps écoulé » (0x80A10B8), « quitter ? » (0x80A10E8), puis, en fin de combat
//   (0x80A10F8), « plus de balles en combat » (issue 8) et « plus de balles après une capture » (issue 7) ;
// - textes : phrases de combat (PIERRE / APPÂT / surveille / se fâche / mange / annonceur) et menu BALL/APPAT/PIERRE/FUITE.
import type { SafariData, SafariTexts } from '@shared/safariData'
import { SAFARI_EXIT } from '@shared/safari'
import { engineOf, type Reader } from './gbaMaps'
import { chr } from './gbaText'
import { specialFunc } from './romSpecialScan'
import { buildTable, findStdTable } from './gbaScripts'
import { buildScriptIr } from './scriptIr'
import { extractMultichoice } from './gbaMultichoice'
import { extractPocketNames } from './gbaStdStrings'
import { extractSafariEm } from './gbaSafariEm'

const BASE = 0x08000000
const LOCKALL = 0x69
const SETVAR = 0x16

// Scripts des pools de constantes qui suivent ExitSafariMode (mots de la ROM qui pointent sur lockall / setvar).
export function findSafariScripts(r: Reader): number[] | null {
  const exit = specialFunc(r, SAFARI_EXIT)
  if (exit === null) return null
  const found: number[] = []
  for (let o = (exit + 3) & ~3; o < exit + 0x140 && found.length < 4; o += 4) {
    const w = r.u32(o)
    // un script peut être à une adresse impaire (0x81BE61D) ; une fonction Thumb (impaire) commence par 0xB5 (push), jamais 0x69/0x16
    if (w < BASE || w >= BASE + r.rom.length || found.includes(w)) continue
    const op = r.u8(w - BASE)
    if (op === LOCKALL || op === SETVAR) found.push(w)
  }
  return found.length === 4 ? found : null
}

function encode(s: string): number[] {
  return [...s].map((c) => (c === ' ' ? 0 : c >= 'A' && c <= 'Z' ? 0xbb + c.charCodeAt(0) - 65 : 0xd5 + c.charCodeAt(0) - 97))
}

// Nombre d'octets d'argument des codes de contrôle 0xFC (jeu gen 3).
const FC_ARGS: Record<number, number> = { 1: 1, 2: 1, 3: 1, 4: 3, 5: 1, 6: 1, 8: 1, 0xb: 2, 0xc: 1, 0xd: 1, 0xe: 1, 0x10: 2, 0x11: 1, 0x12: 1, 0x13: 1, 0x14: 1 }

// Texte de combat : {23} = joueur, {6} = monstre sauvage ; un code 0xFC devient `sep`.
function readText(r: Reader, start: number, sep = ''): string {
  let out = ''
  for (let i = start; i < start + 200; i++) {
    const b = r.u8(i)
    if (b === 0xff) break
    if (b === 0xfd) out += { 0x23: '{PLAYER}', 0x06: '{MON}' }[r.u8(++i)] ?? ''
    else if (b === 0xfc) {
      i += 1 + (FC_ARGS[r.u8(i + 1)] ?? 0)
      out += sep
    } else if (b === 0xfe || b === 0xfa) out += '\n'
    else if (b === 0xfb) out += '\n\n'
    else out += chr(b) ?? ''
  }
  return out
}

// Début de la chaîne qui contient `at` (la précédente se termine par 0xFF).
function startOf(r: Reader, at: number): number {
  let i = at
  while (i > 0 && r.u8(i - 1) !== 0xff && at - i < 200) i--
  return i
}

function find(r: Reader, s: string, from = 0): number {
  return r.rom.indexOf(Buffer.from(encode(s)), from)
}

// Phrase qui contient l'un des motifs `s` (un par langue, essayés dans l'ordre) et qui commence par le code `who` (0x23 joueur, 0x06 monstre sauvage) : phrases de combat.
function battleLine(r: Reader, anchors: (string | number[])[], who: number): string | null {
  for (const s of anchors) {
    const pat = Buffer.from(typeof s === 'string' ? encode(s) : s)
    for (let at = r.rom.indexOf(pat); at >= 0; at = r.rom.indexOf(pat, at + 1)) {
      const st = startOf(r, at)
      if (r.u8(st) === 0xfd && r.u8(st + 1) === who) return readText(r, st).trim()
    }
  }
  return null
}

export function extractSafariTexts(r: Reader): Partial<SafariTexts> {
  const out: Partial<SafariTexts> = {}
  const set = (k: keyof SafariTexts, v: string | null): void => {
    if (v) (out as Record<string, string>)[k] = v
  }
  // ancres : français puis anglais (ROM USA)
  set('rock', battleLine(r, ['une PIERRE au', 'threw a ROCK'], 0x23))
  set('bait', battleLine(r, ['un APPAT au', 'threw some BAIT'], 0x23))
  set('watch', battleLine(r, [' surveille', ' is watching'], 6))
  set('angry', battleLine(r, [[...encode(' se f'), 0x68, ...encode('che')], ' is angry'], 6)) // « se fâche » (0x68 = â)
  set('eating', battleLine(r, [' mange', ' is eating'], 6))
  for (const balls of [
    [...encode('plus de'), 0xfe, ...encode('SAFARI BALLS')],
    [...encode('out of'), 0xfe, ...encode('SAFARI BALLS')]
  ]) {
    const at = r.rom.indexOf(Buffer.from(balls))
    if (at >= 0) {
      set('noBalls', readText(r, startOf(r, at)).trim())
      break
    }
  }
  // menu : quatre mots séparés par des codes 0xFC (« BALL APPAT / PIERRE FUITE », US : « BALL BAIT / ROCK RUN »)
  menu: for (const [stone, run] of [['PIERRE', 'FUITE'], ['ROCK', 'RUN']]) {
    for (let p = find(r, stone); p >= 0; p = find(r, stone, p + 1)) {
      const words = readText(r, startOf(r, p), '|').split(/[|\n]/).filter((w) => w.length > 0)
      if (words.length === 4 && words[3] === run) {
        out.menu = words
        break menu
      }
    }
  }
  return out
}

export function extractSafari(r: Reader): SafariData | null {
  const scripts = findSafariScripts(r)
  if (!scripts) return null
  const em = engineOf(r) === 'emerald' ? extractSafariEm(r) : null // Hoenn : combat avec blocs, mangeoires
  const table = buildTable(engineOf(r))
  const roots = em?.feeder !== undefined ? [...scripts, em.feeder + BASE] : scripts
  const ir = buildScriptIr(r, table, findStdTable(r, table) ?? [], roots, extractMultichoice(r), extractPocketNames(r))
  const [timeUp, retire, outInBattle, outAfterCatch] = scripts.map((s) => s - BASE)
  return { scripts: { timeUp, retire, outInBattle, outAfterCatch }, ir, texts: extractSafariTexts(r), ...(em ? { em } : {}) }
}
