// Côté application : lance le moteur de la partie 2, lui passe les demandes de la page 2 et le surveille.
import { app, ipcMain, type WebContents } from 'electron'
import { spawn, type ChildProcess } from 'child_process'
import { randomBytes } from 'crypto'
import { createServer, type Server } from 'net'
import { tmpdir } from 'os'
import { join } from 'path'
import { tr } from '@shared/lang/tr'
import { IPC } from '@shared/api'
import type { SaveStatus } from '@shared/mon'
import { routeIpc, type Route } from './capture'
import { ENGINE_ENV, type EngineConfig } from './engine'
import { syncGuestBroker, syncSoloProfile } from './guests'
import { Link, waitToken } from './pipe'
import type { Player } from './playerDir'
import { guardOf, registry } from './shared'

const START_MS = 30000
const TWIN = 'p2'

interface Running {
  child: ChildProcess
  link: Link
  player: Player
}
let running: Running | null = null
let starting: Promise<void> | null = null
let view: WebContents | null = null
const views = new Set<number>() // toute page déjà attachée à la partie 2 : ne redevient jamais une page de la partie 1
const lostCbs = new Set<() => void>()

const stopped = (): Error => new Error(tr('La partie 2 s’est arrêtée.', 'Game 2 has stopped.'))

// À appeler avant l'enregistrement des réponses du jeu (ipc.ts).
export function installTwinRouting(own: Route['own']): void {
  routeIpc(ipcMain, {
    own,
    isTwin: (id) => views.has(id),
    ask: (ch, args) => (running ? running.link.ask(ch, args) : Promise.reject(stopped())),
    say: (ch, args) => running?.link.say(ch, args),
    changed: async () => {
      await running?.link.ask('twin:reread', []).catch(() => undefined) // moteur arrêté : rien à relire
    }
  })
}

export function attachTwinView(wc: WebContents): void {
  view = wc
  views.add(wc.id)
}

export const twinPlayer = (): Player | null => running?.player ?? null

// Prévenu quand la partie 2 s'arrête sans qu'on l'ait demandé (plantage).
export function onTwinLost(cb: () => void): () => void {
  lostCbs.add(cb)
  return () => lostCbs.delete(cb)
}

async function answer(channel: string, args: unknown[]): Promise<unknown> {
  const g = guardOf(registry, TWIN)
  const name = String(args[0] ?? '')
  if (channel === 'twin:claim') return g.claim(name)
  if (channel === 'twin:release') return g.release()
  if (channel === 'twin:taken') return g.taken(name)
  if (channel === 'twin:lock') return g.lock(name)
  if (channel === 'twin:unlock') return g.unlock(name)
  throw new Error(`demande inconnue : ${channel}`)
}

function listen(server: Server, path: string): Promise<void> {
  return new Promise((ok, no) => {
    server.once('error', no)
    server.listen(path, () => ok())
  })
}

export function startTwin(player: Player): Promise<void> {
  if (running || starting) return Promise.reject(new Error(tr('Une deuxième partie est déjà ouverte.', 'A second game is already open.')))
  starting = launch(player).finally(() => (starting = null))
  return starting
}

async function launch(player: Player): Promise<void> {
  if (player.kind === 'solo') syncSoloProfile()
  else if (player.kind === 'guest') syncGuestBroker(player.id)
  const id = randomBytes(16).toString('hex')
  const pipe = process.platform === 'win32' ? `\\\\.\\pipe\\pokecore-${id}` : join(tmpdir(), `pokecore-${id}.sock`)
  const token = randomBytes(32)
  const server = createServer()
  await listen(server, pipe)
  const cfg: EngineConfig = { pipe, token: token.toString('hex'), userData: app.getPath('userData'), player }
  const env: NodeJS.ProcessEnv = { ...process.env, [ENGINE_ENV]: JSON.stringify(cfg) }
  delete env['ELECTRON_RUN_AS_NODE']
  const child = spawn(process.execPath, app.isPackaged ? [] : [app.getAppPath()], { env, stdio: 'ignore', windowsHide: true })
  try {
    const link = await new Promise<Link>((ok, no) => {
      const timer = setTimeout(() => no(new Error(tr('La partie 2 ne démarre pas.', 'Game 2 does not start.'))), START_MS)
      const fail = (e?: Error): void => {
        clearTimeout(timer)
        no(e ?? stopped())
      }
      child.once('error', fail)
      child.once('exit', () => fail())
      server.on('connection', (socket) => {
        // un programme sans la bonne clé est renvoyé, on attend toujours le vrai moteur
        waitToken(socket, token).then((early) => {
          const l: Link = new Link(socket, {
            ask: answer,
            say: (ch, args) => {
              if (ch === 'twin:ready') {
                clearTimeout(timer)
                ok(l)
              } else if (view && !view.isDestroyed()) view.send(ch, ...args)
            },
            close: () => ended(l)
          }, early)
          socket.resume()
        }, () => undefined)
      })
    })
    running = { child, link, player }
    if (!link.open) ended(link) // arrêté pendant l'attente
  } catch (e) {
    child.kill()
    registry.drop(TWIN)
    throw e
  } finally {
    server.close()
  }
}

let stopping = false
function ended(link: Link): void {
  if (running?.link !== link) return
  running.child.kill() // tuyau coupé : si le programme vit encore, il ne sert plus à rien
  running = null
  registry.drop(TWIN)
  if (stopping) return
  console.error('[partie 2] moteur arrêté tout seul')
  for (const cb of [...lostCbs]) cb()
}

export async function stopTwin(): Promise<void> {
  const r = running
  if (!r) return
  stopping = true
  try {
    const gone = new Promise<void>((ok) => (r.child.exitCode !== null ? ok() : r.child.once('exit', () => ok())))
    r.link.say('twin:quit', [])
    await Promise.race([gone, new Promise((ok) => setTimeout(ok, 3000))])
    r.link.close()
  } finally {
    stopping = false
  }
}

// Vrai si quitter maintenant ferait perdre quelque chose dans la partie 2.
export async function twinUnsaved(): Promise<boolean> {
  if (!running) return false
  const s = (await running.link.ask(IPC.saveStatus, []).catch(() => null)) as SaveStatus | null
  return s?.dirty === true
}
