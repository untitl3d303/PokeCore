// Journal (log) : tout ce que l'appli écrit dans la console + les plantages, dans un fichier texte.
// Le joueur le joint à un signalement de bug. Dossier : %APPDATA%\<appli>\logs ; la partie précédente reste dans pokecore-prev.log.
import { app, shell, type WebContents } from 'electron'
import { appendFileSync, existsSync, mkdirSync, renameSync, rmSync, statSync } from 'fs'
import { homedir, release, userInfo } from 'os'
import { join } from 'path'
import { format } from 'util'
import { redactLine } from '@shared/logRedact'

const MAX_BYTES = 5 * 1024 * 1024
let file = ''
let size = 0
let home = ''
let user = ''

function write(level: string, text: string): void {
  if (!file || size > MAX_BYTES) return
  const line = `${new Date().toISOString()} [${level}] ${redactLine(text, home, user)}\n`
  try {
    appendFileSync(file, line)
    size += Buffer.byteLength(line)
    if (size > MAX_BYTES) appendFileSync(file, '--- journal plein (5 Mo), suite ignorée ---\n')
  } catch {
    // disque plein / droits : on ne fait pas planter le jeu pour un journal
  }
}

export function logPath(): string {
  return file
}

export function startLog(name = 'pokecore'): void {
  try {
    home = homedir()
    user = userInfo().username
  } catch {
    // ignore
  }
  try {
    const dir = app.getPath('logs')
    mkdirSync(dir, { recursive: true })
    file = join(dir, `${name}.log`)
    const prev = join(dir, `${name}-prev.log`)
    if (existsSync(file)) {
      rmSync(prev, { force: true })
      renameSync(file, prev)
    }
    size = 0
  } catch {
    file = ''
    return
  }
  write('info', `PokeCore ${app.getVersion()} · Electron ${process.versions.electron} · Windows ${release()} · ${process.arch}`)

  for (const level of ['log', 'info', 'warn', 'error'] as const) {
    const orig = console[level].bind(console)
    console[level] = (...args: unknown[]) => {
      orig(...args)
      write(level, format(...args))
    }
  }
  process.on('uncaughtException', (e) => write('crash', e?.stack ?? String(e)))
  process.on('unhandledRejection', (e) => write('crash', e instanceof Error ? (e.stack ?? e.message) : String(e)))
  app.on('render-process-gone', (_e, _wc, d) => write('crash', `fenêtre plantée : ${d.reason} (code ${d.exitCode})`))
  app.on('child-process-gone', (_e, d) => write('crash', `processus ${d.type} arrêté : ${d.reason}`))
}

// Erreurs et avertissements de la fenêtre du jeu (React, Phaser, réseau).
export function watchWindowLog(wc: WebContents): void {
  wc.on('console-message', (e) => {
    const lvl = (e as unknown as { level: string | number }).level
    const isErr = lvl === 'error' || lvl === 3
    const isWarn = lvl === 'warning' || lvl === 2
    if (!isErr && !isWarn) return
    const ev = e as unknown as { message: string; sourceId?: string; lineNumber?: number }
    write(isErr ? 'page-error' : 'page-warn', `${ev.message}${ev.sourceId ? ` (${ev.sourceId.split('/').pop()}:${ev.lineNumber ?? 0})` : ''}`)
  })
  wc.on('preload-error', (_e, _p, err) => write('crash', `preload : ${err.stack ?? err.message}`))
}

export function openLogFolder(): void {
  if (file && existsSync(file) && statSync(file).isFile()) shell.showItemInFolder(file)
  else void shell.openPath(app.getPath('logs'))
}
