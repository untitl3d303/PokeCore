// ROM 3DS du joueur : retenue par son chemin (jamais copiée), ouverte une seule fois pour tout le programme.
import { statSync } from 'fs'
import { GEN7_PLAYABLE } from '../../shared/gen7Gate'
import { ultraTitle, type UltraRomView } from '../../shared/ultraRom'
import { locateUltraSun } from './dexRom'
import { openRom3ds, type Rom3ds } from './rom'
import { check3ds, fileKey, peek3dsCached } from './ultraCheck'
import { readUltra, writeUltra } from './ultraFile'

let open: { key: string; rom: Rom3ds } | null = null

/** la ROM présente (retenue, ou à l'ancien emplacement) */
export function ultraPresent(): { path: string; code: string; id: string } | null {
  const { path } = locateUltraSun()
  const peek = path ? peek3dsCached(path) : null
  return path && peek?.ok ? { path, code: peek.code, id: peek.id } : null
}

/** L'ouverture partagée. L'objet change quand la ROM change : les mémoires le comparent. */
export function ultraRom(): Rom3ds | null {
  const { path } = locateUltraSun()
  const key = path ? fileKey(path) : null
  if (open && open.key !== key) {
    open.rom.close()
    open = null
  }
  if (!path || !key) return null
  open ??= { key, rom: openRom3ds(path) }
  return open.rom
}

export function ultraView(): UltraRomView {
  if (!GEN7_PLAYABLE) return { status: 'none' }
  const found = ultraPresent()
  if (found) return { status: 'ok', title: ultraTitle(found.code), code: found.code, path: found.path }
  const s = readUltra()
  return s.path ? { status: 'missing', title: ultraTitle(s.code), code: s.code, path: s.path } : { status: 'none' }
}

export async function importUltra(path: string): Promise<{ ok: true; title: string } | { ok: false; message: string }> {
  const checked = check3ds(path)
  if (!checked.ok) return { ok: false, message: checked.message }
  const st = statSync(path)
  // ajoutée (ou remise) par le joueur : les combats repassent dessus ; déjà là, son choix est gardé
  const applied = ultraPresent() ? readUltra().applied : undefined
  writeUltra({ applied, path, code: checked.code, size: st.size, mtimeMs: st.mtimeMs })
  return { ok: true, title: checked.title }
}

export function removeUltra(): UltraRomView {
  writeUltra({ removed: true, applied: readUltra().applied })
  ultraRom() // plus de ROM : l'ouverture est fermée
  return ultraView()
}
