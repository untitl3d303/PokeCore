import { isValidUsername, normalizeUsername } from '@shared/coop/netProtocol'
import { recoverName } from './ownServer'
import { connectNetwork, disconnectNetwork, type NetStatus } from './session'

// Retrouve mon nom sur ce PC avec son code de récupération, amis compris.
export async function takeBackName(raw: string, code: string): Promise<'ok' | 'wrong' | 'network'> {
  const name = normalizeUsername(raw)
  if (!isValidUsername(name)) return 'wrong'
  const r = await recoverName(name, code)
  if (typeof r === 'string') return r
  disconnectNetwork()
  await window.api.setProfile({ username: name, rename: true })
  await window.api.setFriends(r.friends)
  await connectNetwork(name)
  return 'ok'
}

// Mon nom appartient à quelqu'un d'autre : j'en prends un nouveau. Mes amis reçoivent une nouvelle demande de ma part.
export async function changeTakenName(raw: string): Promise<NetStatus> {
  const name = normalizeUsername(raw)
  if (!isValidUsername(name)) return 'invalid'
  const before = (await window.api.getProfile()).username
  const mine = await window.api.getFriends()
  await window.api.setFriends(mine.filter((f) => f.name !== name).map((f) => (f.status === 'friend' ? { ...f, status: 'pending-out' } : f)))
  const res = await connectNetwork(name)
  if (res === 'online') await window.api.setProfile({ username: name, rename: true })
  else {
    await window.api.setFriends(mine)
    void connectNetwork(before)
  }
  return res
}
