// Mise à jour automatique : regarde la dernière Release GitHub, télécharge l'installeur, vérifie son empreinte
// SHA-256 (fichier SHA256.txt de la même Release), puis le lance en silencieux et ferme le jeu.
// Seulement dans l'.exe installé (pas en dev). Rien n'est installé sans le clic du joueur.
import { tr } from '@shared/lang/tr'
import { app, BrowserWindow, net, shell } from 'electron'
import { spawn } from 'child_process'
import { createHash } from 'crypto'
import { writeFile } from 'fs/promises'
import { join } from 'path'
import { IPC } from '@shared/api'
import { compareVersions, pickAssets, shaFor, UPDATE_REPO, type Release, type UpdateInfo, type UpdateState } from '@shared/update'

let latest: Release | null = null

async function getJson<T>(url: string): Promise<T> {
  const res = await net.fetch(url, { headers: { 'User-Agent': 'PokeCore-updater', Accept: 'application/vnd.github+json' } })
  if (!res.ok) throw new Error(`GitHub ${res.status}`)
  return (await res.json()) as T
}

export async function checkForUpdate(): Promise<UpdateState> {
  if (!app.isPackaged) return { kind: 'none' }
  try {
    const r = await getJson<Release>(`https://api.github.com/repos/${UPDATE_REPO}/releases/latest`)
    if (r.draft || r.prerelease || !pickAssets(r) || compareVersions(r.tag_name, app.getVersion()) <= 0) return { kind: 'none' }
    latest = r
    const info: UpdateInfo = { version: r.tag_name.replace(/^v/i, ''), notes: (r.body ?? '').slice(0, 2000), page: r.html_url }
    console.log(`mise à jour disponible : ${app.getVersion()} -> ${info.version}`)
    return { kind: 'available', info }
  } catch (e) {
    console.warn('vérification de mise à jour impossible :', (e as Error).message)
    return { kind: 'none' } // hors ligne, dépôt privé... : on ne dérange pas le joueur
  }
}

function progress(percent: number): void {
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send(IPC.updateProgress, percent)
}

async function download(url: string, total: number): Promise<Buffer> {
  const res = await net.fetch(url, { headers: { 'User-Agent': 'PokeCore-updater' } })
  if (!res.ok || !res.body) throw new Error(tr(`téléchargement refusé (${res.status})`, `download refused (${res.status})`))
  const size = Number(res.headers.get('content-length')) || total
  const parts: Uint8Array[] = []
  let got = 0
  let last = -1
  const reader = res.body.getReader()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    parts.push(value)
    got += value.length
    const pct = size ? Math.floor((got / size) * 100) : 0
    if (pct !== last) progress((last = pct))
  }
  return Buffer.concat(parts)
}

// Renvoie un message d'erreur, ou ne revient pas (le jeu se ferme pour laisser l'installeur travailler).
export async function installUpdate(): Promise<string> {
  const r = latest
  const a = r && pickAssets(r)
  if (!r || !a) return tr('Aucune mise à jour à installer.', 'No update to install.')
  if (process.platform === 'darwin') {
    // Mac : pas d'installeur silencieux (.dmg non signé) -> on ouvre la page de la Release.
    void shell.openExternal(r.html_url)
    return tr('Page de téléchargement ouverte : glisse la nouvelle version dans Applications.', 'Download page opened: drag the new version into Applications.')
  }
  try {
    const sumsText = Buffer.from(await download(a.sums.browser_download_url, 0)).toString('utf8')
    const expected = shaFor(sumsText, a.exe.name)
    if (!expected) return tr('Empreinte de l’installeur introuvable : mise à jour annulée.', 'Installer checksum not found: update cancelled.')
    const exe = await download(a.exe.browser_download_url, 0)
    const actual = createHash('sha256').update(exe).digest('hex')
    if (actual !== expected) {
      console.error(`empreinte différente : attendu ${expected}, reçu ${actual}`)
      return tr('Le fichier téléchargé est abîmé ou modifié : mise à jour annulée.', 'The downloaded file is damaged or modified: update cancelled.')
    }
    const path = join(app.getPath('temp'), a.exe.name)
    await writeFile(path, exe)
    console.log(`installation de ${a.exe.name}`)
    // /S = silencieux, --updated + --force-run = relance PokeCore à la fin (installeur NSIS d'electron-builder).
    spawn(path, ['/S', '--updated', '--force-run'], { detached: true, stdio: 'ignore' }).unref()
    setTimeout(() => app.quit(), 300)
    return ''
  } catch (e) {
    console.error('mise à jour échouée :', e)
    return tr(`Mise à jour impossible : ${(e as Error).message}`, `Update failed: ${(e as Error).message}`)
  }
}
