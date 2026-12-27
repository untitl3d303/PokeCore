// Moteur de la partie 2 : le même programme, lancé par l'application sans aucune fenêtre. Toute la logique du jeu garde UNE
// partie en mémoire ; un deuxième programme en garde donc une deuxième, sans que les fichiers du jeu le sachent.
import { app, ipcMain } from 'electron'
import { connect } from 'net'
import { join } from 'path'
import { bumpCacheGen } from '../cacheGen'
import { refreshLang } from '../gameLang'
import { startLog } from '../logFile'
import { rereadDs } from '../nds/dsStore'
import { captureIpc } from './capture'
import { Link } from './pipe'
import { setPlayer, type Player } from './playerDir'
import { setGuard } from './shared'

export const ENGINE_ENV = 'POKECORE_MOTEUR2'

export interface EngineConfig {
  pipe: string
  token: string
  userData: string
  player: Player
}

// Réglage reçu de l'application (null = lancement normal du jeu).
export function engineConfig(): EngineConfig | null {
  const raw = process.env[ENGINE_ENV]
  if (!raw) return null
  delete process.env[ENGINE_ENV]
  try {
    const c = JSON.parse(raw) as EngineConfig
    return typeof c.pipe === 'string' && typeof c.token === 'string' && typeof c.userData === 'string' && c.player ? c : null
  } catch {
    return null
  }
}

export function runEngine(cfg: EngineConfig, register: () => void): void {
  app.setPath('userData', cfg.userData)
  app.setPath('sessionData', join(cfg.userData, 'moteur2')) // Chromium refuse que deux programmes partagent ce dossier
  app.disableHardwareAcceleration()
  startLog('pokecore-partie2')
  setPlayer(cfg.player)

  const quit = (): void => app.exit(0)
  // ROM, cache ou langue changés par l'application : ce qui est gardé en mémoire ici ne vaut plus rien
  const reread = async (): Promise<void> => {
    rereadDs()
    bumpCacheGen()
    await refreshLang()
  }
  let link: Link | null = null
  const game = captureIpc(ipcMain, (ch, args) => link?.say(ch, args))
  setGuard({
    claim: async (s) => (await link!.ask('twin:claim', [s])) === true,
    release: async () => void (await link!.ask('twin:release', [])),
    taken: async (s) => (await link!.ask('twin:taken', [s])) === true,
    lock: async (n) => void (await link!.ask('twin:lock', [n])),
    unlock: async (n) => void (await link!.ask('twin:unlock', [n]))
  })

  void app.whenReady().then(() => {
    register()
    const socket = connect(cfg.pipe)
    socket.once('error', quit)
    socket.once('connect', () => {
      socket.write(Buffer.from(cfg.token, 'hex'))
      link = new Link(socket, {
        ask: (ch, args) => (ch === 'twin:reread' ? reread() : game.ask(ch, args)),
        say: (ch, args) => (ch === 'twin:quit' ? quit() : game.say(ch, args)),
        close: quit // application fermée ou plantée : le moteur ne reste jamais seul en mémoire
      })
      link.say('twin:ready', [])
    })
  })
}
