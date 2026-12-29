// Dossier de ROM : parcouru à la demande, en lecture seule. Chaque .gba / .nds / .3ds est d'abord écarté sur son en-tête,
// puis validé par les mêmes fonctions que l'import fichier par fichier.
import { open, readdir, stat } from 'fs/promises'
import { basename, join } from 'path'
import { dsTitle } from '@shared/dsRom'
import { GEN7_PLAYABLE } from '@shared/gen7Gate'
import { HOENN_PLAYABLE } from '@shared/hoennGate'
import { JOHTO_PLAYABLE } from '@shared/johtoGate'
import { SINNOH_PLAYABLE } from '@shared/sinnohGate'
import { GBA_HEADER_SIZE, isGen4Code, isHeartGoldCode, parseRomHeader } from '@shared/rom'
import { compareFound, ROM_SLOTS, type FolderReport, type FoundRom, type IgnoredRom, type IgnoredWhy, type RomSlot } from '@shared/romFolder'
import { peek3ds } from './n3ds/ultraCheck'
import { checkDs } from './nds/dsStore'
import { dsCodeOf, readRomInfo } from './rom'

export const MAX_DEPTH = 4
export const MAX_ENTRIES = 20000 // entrées vues en tout (dossier choisi trop large : disque entier...)
export const MAX_ROMS = 200

export interface RomFile {
  path: string
  depth: number
}

const ROM_FILE = GEN7_PLAYABLE ? /\.(gba|nds|3ds|cci)$/i : /\.(gba|nds)$/i

/** Fichiers .gba, .nds (et .3ds, .cci) du dossier, sous-dossiers compris. Liens non suivis, dossiers interdits ignorés. */
export async function listRomFiles(root: string): Promise<{ files: RomFile[]; truncated: boolean; gone: boolean }> {
  const files: RomFile[] = []
  let seen = 0
  let truncated = false
  let gone = false
  // Niveau par niveau : à la limite, ce sont les fichiers les plus proches qui restent.
  let level = [root]
  for (let depth = 0; level.length; depth++) {
    const next: string[] = []
    for (const dir of level) {
      let entries
      try {
        entries = await readdir(dir, { withFileTypes: true })
      } catch {
        if (depth === 0) gone = true
        continue
      }
      for (const e of entries) {
        if (++seen > MAX_ENTRIES || files.length >= MAX_ROMS) return { files, truncated: true, gone }
        if (e.isSymbolicLink()) continue
        if (e.isDirectory()) {
          if (depth < MAX_DEPTH) next.push(join(dir, e.name))
          else truncated = true
        } else if (e.isFile() && ROM_FILE.test(e.name)) files.push({ path: join(dir, e.name), depth })
      }
    }
    level = next
  }
  return { files, truncated, gone }
}

async function headOf(path: string): Promise<Buffer> {
  const f = await open(path, 'r')
  try {
    const b = Buffer.alloc(GBA_HEADER_SIZE)
    const { bytesRead } = await f.read(b, 0, b.length, 0)
    return b.subarray(0, bytesRead)
  } finally {
    await f.close()
  }
}

// En-tête GBA cohérent (octet fixe et somme de contrôle) : sinon le fichier est abîmé, pas seulement non géré.
function gbaHeaderSound(h: Buffer): boolean {
  if (h.length < GBA_HEADER_SIZE || h[0xb2] !== 0x96) return false
  let chk = -0x19
  for (let i = 0xa0; i <= 0xbc; i++) chk -= h[i]
  return (chk & 0xff) === h[0xbd]
}

type Seen = Omit<FoundRom, 'path' | 'fileName' | 'depth'> | { why: IgnoredWhy }

export async function identifyRom(path: string): Promise<Seen> {
  try {
    if (/\.(3ds|cci)$/i.test(path)) {
      const p = peek3ds(path) // en-têtes seulement
      if (!p.ok) return { why: p.why === 'other' ? 'unsupported' : p.why }
      return { slot: 'ultra', gameCode: p.code, name: p.title, sha1: p.id }
    }
    const head = await headOf(path)
    if (/\.gba$/i.test(path)) {
      const h = parseRomHeader(head)
      if (!h.ok) return { why: gbaHeaderSound(head) ? 'unsupported' : 'damaged' }
      if (!HOENN_PLAYABLE && h.support.region === 'hoenn') return { why: 'soon' }
    } else {
      if (head.length < GBA_HEADER_SIZE) return { why: 'damaged' }
      const code = await dsCodeOf(path)
      if (!isGen4Code(code)) {
        if (!dsTitle(code)) return { why: 'unsupported' }
        const ds = checkDs(path)
        return ds.ok ? { slot: 'ds', gameCode: ds.code, name: `${ds.title} (${ds.code[3] === 'F' ? 'FR' : 'EN'})` } : { why: 'unreadable' }
      }
      if (isHeartGoldCode(code) ? !JOHTO_PLAYABLE : !SINNOH_PLAYABLE) return { why: 'soon' }
    }
    const r = await readRomInfo(path)
    if (r.status !== 'ok') return { why: /\.gba$/i.test(path) ? 'damaged' : 'unreadable' }
    const { region, gameCode, gameName, sha1 } = r.rom
    return { slot: region as RomSlot, gameCode, name: gameName, sha1 } // Unys passe par la case DS
  } catch {
    return { why: 'damaged' }
  }
}

/** Compte rendu du dossier ; `progress` après chaque fichier. Rien n'est retenu ni modifié ici. */
export async function scanFolder(folder: string, lang: 'fr' | 'en', progress: (done: number, total: number) => void = () => {}): Promise<FolderReport> {
  const { files, truncated, gone } = await listRomFiles(folder)
  const found: FoundRom[] = []
  const ignored: IgnoredRom[] = []
  progress(0, files.length)
  for (const [i, f] of files.entries()) {
    const seen = await identifyRom(f.path)
    const fileName = basename(f.path)
    if ('why' in seen) ignored.push({ path: f.path, fileName, why: seen.why })
    else found.push({ ...seen, path: f.path, fileName, depth: f.depth })
    progress(i + 1, files.length)
  }
  const order = compareFound(lang)
  found.sort((a, b) => ROM_SLOTS.indexOf(a.slot) - ROM_SLOTS.indexOf(b.slot) || order(a, b))
  return { folder, found, ignored, total: files.length, truncated, gone }
}

export async function isFolder(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory()
  } catch {
    return false
  }
}
