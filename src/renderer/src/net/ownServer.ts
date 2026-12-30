import { normalizeUsername, type FriendEntry } from '@shared/coop/netProtocol'
import { TransportError } from './transport'
import { tr } from '@shared/lang/tr'

// Serveur en ligne de PokeCore : chaque nom est réservé à celui qui l'a pris le premier.
// Preuve : une clé au hasard gardée sur ce PC. Code de récupération : pour retrouver son nom sur un autre PC.
// Le serveur ne garde que leurs empreintes.
export const OWN_SERVER: string = import.meta.env.VITE_POKECORE_SERVER || 'https://pokecore.pokecore-server.workers.dev'

const CODE_CHARS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ' // 32 signes, sans I L O U (confondus avec 1 et 0)
interface NameKey {
  key: string
  code: string
  reserved: boolean // le serveur a confirmé la réservation
}
const slot = (name: string): string => 'pokecore.netKey.' + normalizeUsername(name)
const random = (n: number): number[] => [...crypto.getRandomValues(new Uint8Array(n))]
const newKey = (): string => random(16).map((b) => b.toString(16).padStart(2, '0')).join('')

function read(name: string): NameKey | null {
  try {
    const k = JSON.parse(localStorage.getItem(slot(name)) ?? 'null') as NameKey | null
    return k?.key && k.code ? k : null
  } catch {
    return null
  }
}
// Écrite sur le disque sans attendre : un jeu coupé net juste après la réservation perdrait son nom pour toujours.
async function write(name: string, k: NameKey): Promise<void> {
  localStorage.setItem(slot(name), JSON.stringify(k))
  await globalThis.window?.api?.flushStorage?.().catch(() => {})
}

// Code tapé à la main : minuscules, espaces et tirets acceptés, O lu 0, I et L lus 1. '' = pas un code.
export function cleanCode(raw: string): string {
  const c = raw.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1')
  return c.length === 16 && [...c].every((x) => CODE_CHARS.includes(x)) ? c : ''
}
export function showCode(code: string): string {
  return code.match(/.{4}/g)?.join('-') ?? code
}
// Code de récupération de ce nom ('' = pas encore réservé depuis ce PC).
export function recoveryCode(name: string): string {
  const k = read(name)
  return k?.reserved ? k.code : ''
}

async function post(server: string, path: string, body: object): Promise<Response> {
  try {
    return await fetch(server + path, { method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(10000) })
  } catch {
    throw new TransportError('network', tr('Impossible de joindre le serveur.', 'Cannot reach the server.'))
  }
}

// Clé de connexion ; réserve le nom la première fois. Rejette « id-taken » si quelqu'un d'autre l'a déjà.
export async function reserveName(raw: string, server = OWN_SERVER): Promise<string> {
  const name = normalizeUsername(raw)
  let k = read(name)
  if (k?.reserved) return k.key
  if (!k) await write(name, (k = { key: newKey(), code: random(16).map((b) => CODE_CHARS[b & 31]).join(''), reserved: false }))
  const r = await post(server, '/name', { name, key: k.key, code: k.code })
  if (r.status === 409) throw new TransportError('id-taken', tr('Ce nom d’utilisateur est déjà pris.', 'This username is already taken.'))
  if (!r.ok) throw new TransportError('network', tr('Impossible de joindre le serveur.', 'Cannot reach the server.'))
  await write(name, { ...k, reserved: true })
  return k.key
}

// Le serveur a refusé la clé (nom repris sur un autre PC) : on redemandera la réservation la prochaine fois.
export function keyRefused(name: string): void {
  const k = read(name)
  if (k) void write(name, { ...k, reserved: false })
}

// Reprend un nom avec son code : ce PC reçoit une clé neuve, l'ancien perd l'accès. Renvoie les amis connus du serveur.
export async function recoverName(raw: string, rawCode: string, server = OWN_SERVER): Promise<{ friends: FriendEntry[] } | 'wrong' | 'network'> {
  const name = normalizeUsername(raw)
  const code = cleanCode(rawCode)
  if (!code) return 'wrong'
  const key = newKey()
  try {
    const r = await post(server, '/recover', { name, key, code })
    if (r.status === 403 || r.status === 400) return 'wrong'
    if (!r.ok) return 'network'
    const { friends } = (await r.json()) as { friends?: FriendEntry[] }
    await write(name, { key, code, reserved: true })
    return { friends: friends ?? [] }
  } catch {
    return 'network'
  }
}
