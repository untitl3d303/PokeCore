// Reconnaître une ROM 3DS Ultra-Soleil ou Ultra-Lune, sans la copier (sans electron : testable).
// Ultra-Lune : supposée, jamais essayée (nous n'avons que la ROM d'Ultra-Soleil ; code A2B supposé).
import { closeSync, fstatSync, openSync, readSync, statSync } from 'fs'
import { createHash } from 'crypto'
import { BALL_MODELS } from '../../shared/n3ds/ballEffect'
import { tr } from '../../shared/lang/tr'
import { ultraTitle } from '../../shared/ultraRom'
import { DEX_ORDER, EVOLUTIONS, ICONS, ITEM_ICONS, MEGAS } from './dexTables'
import { RESOURCES, SEQUENCES } from './effectLoad'
import { openGarc } from './garc'
import { MODELS, PER_MODEL, PERSONAL } from './monIndex'
import { openRom3ds } from './rom'

export type Why3ds = 'encrypted' | 'other' | 'damaged'
export type Peek3ds = { ok: true; code: string; title: string; id: string } | { ok: false; why: Why3ds; message: string }

function refused(why: Why3ds): Peek3ds {
  const messages: Record<Why3ds, () => string> = {
    encrypted: () => tr('Cette ROM 3DS est chiffrée : il faut une copie déchiffrée.', 'This 3DS ROM is encrypted: a decrypted copy is needed.'),
    other: () => tr('Ce n’est pas le bon jeu 3DS : il faut Ultra-Soleil ou Ultra-Lune.', 'This is not the right 3DS game: Ultra Sun or Ultra Moon is needed.'),
    damaged: () => tr('ROM 3DS illisible ou abîmée.', 'Unreadable or damaged 3DS ROM.')
  }
  return { ok: false, why, message: messages[why]() }
}

/** lit seulement les en-têtes NCSD et NCCH */
export function peek3ds(path: string): Peek3ds {
  let h: number
  try {
    h = openSync(path, 'r')
  } catch {
    return refused('damaged')
  }
  try {
    const read = (offset: number): Buffer | null => {
      const b = Buffer.alloc(0x200)
      return readSync(h, b, 0, b.length, offset) === b.length ? b : null
    }
    const ncsd = read(0)
    if (!ncsd || ncsd.toString('latin1', 0x100, 0x104) !== 'NCSD') return refused('damaged')
    const at = ncsd.readUInt32LE(0x120) * 0x200
    const ncch = read(at)
    if (!ncch || ncch.toString('latin1', 0x100, 0x104) !== 'NCCH') return refused('damaged')
    // le code produit reste lisible dans une ROM chiffrée : un autre jeu est dit « autre » d'abord
    const product = ncch.toString('latin1', 0x150, 0x160).replace(/\0+$/, '')
    const code = /^CTR-P-(A2[AB].)$/.exec(product)?.[1]
    if (!code) return refused('other')
    if (!(ncch[0x18f] & 4)) return refused('encrypted')
    if (at + ncch.readUInt32LE(0x104) * 0x200 > fstatSync(h).size) return refused('damaged') // fichier coupé
    return { ok: true, code, title: ultraTitle(code), id: createHash('sha1').update(ncch).digest('hex') }
  } catch {
    return refused('damaged')
  } finally {
    closeSync(h)
  }
}

/** change quand le fichier change ; null s'il n'est pas là */
export function fileKey(path: string): string | null {
  try {
    const st = statSync(path)
    return st.isFile() ? `${path}|${st.size}|${st.mtimeMs}` : null
  } catch {
    return null
  }
}

const peeks = new Map<string, Peek3ds>()

/** peek3ds gardé en mémoire par chemin, taille et date ; null sans fichier */
export function peek3dsCached(path: string): Peek3ds | null {
  const key = fileKey(path)
  if (!key) return null
  let p = peeks.get(key)
  if (!p) peeks.set(key, (p = peek3ds(path)))
  return p
}

/** les archives lues par numéro dans le reste du programme, avec leur taille minimale */
const ARCHIVES: readonly (readonly [string, number])[] = [
  [MODELS, 1 + 807 * PER_MODEL],
  [PERSONAL, 808],
  [EVOLUTIONS, 808],
  [MEGAS, 808],
  [DEX_ORDER, 1],
  [ICONS, 808],
  [ITEM_ICONS, 100],
  [SEQUENCES, 1216],
  [RESOURCES, 1],
  [BALL_MODELS, 119],
  ['a/0/3/2', 126], // textes anglais
  ['a/0/3/3', 126], // textes français
  ['a/0/7/3', 4369] // cris
]

/** peek3ds, puis les données utilisées sont bien là (rien n'est décodé) */
export function check3ds(path: string): Peek3ds {
  const head = peek3ds(path)
  if (!head.ok) return head
  try {
    const rom = openRom3ds(path)
    try {
      for (const [archive, min] of ARCHIVES) if (openGarc(rom, archive).count < min) return refused('damaged')
      rom.file('data/sound/niji_sound.bcsar')
    } finally {
      rom.close()
    }
    return head
  } catch {
    return refused('damaged')
  }
}
