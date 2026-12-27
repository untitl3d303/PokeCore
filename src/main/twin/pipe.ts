// Tuyau entre l'application (partie 1, fenêtres) et le moteur caché de la partie 2 : questions, réponses et envois, en binaire.
// Une trame = longueur (4 octets) + valeur sérialisée comme le fait déjà Electron entre une page et le jeu (clone structuré).
import { timingSafeEqual } from 'crypto'
import type { Socket } from 'net'
import { DefaultDeserializer, serialize } from 'v8'

export const TOKEN_BYTES = 32
const MAX_FRAME = 512 * 1024 * 1024 // au-delà : trame abîmée, on coupe

type Frame =
  | ['ask', number, string, unknown[]]
  | ['ok', number, unknown]
  | ['no', number, string]
  | ['say', string, unknown[]]

// Les tableaux lus partagent la mémoire de toute la trame : chacun reçoit la sienne, sinon la page recevrait la trame
// entière à la place de l'image ou du son demandé.
const Base = DefaultDeserializer as unknown as new (b: Buffer) => DefaultDeserializer & { _readHostObject(): NodeJS.ArrayBufferView } // absent des types de Node
class OwnMemory extends Base {
  _readHostObject(): NodeJS.ArrayBufferView {
    const v = super._readHostObject()
    const own = v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength) as ArrayBuffer
    if (Buffer.isBuffer(v)) return Buffer.from(own)
    if (v instanceof DataView) return new DataView(own)
    return new (v.constructor as new (b: ArrayBuffer) => NodeJS.ArrayBufferView)(own)
  }
}

export function pack(v: unknown): Buffer {
  const body = serialize(v)
  const head = Buffer.alloc(4)
  head.writeUInt32LE(body.length)
  return Buffer.concat([head, body])
}

export function unpack(body: Buffer): unknown {
  const d = new OwnMemory(body)
  d.readHeader()
  return d.readValue()
}

// Recolle les morceaux reçus (un gros envoi arrive en centaines de bouts : on ne recopie qu'une fois la trame complète).
export class FrameReader {
  private parts: Buffer[] = []
  private size = 0

  push(chunk: Buffer): Buffer[] {
    this.parts.push(chunk)
    this.size += chunk.length
    const out: Buffer[] = []
    for (;;) {
      if (this.size < 4) return out
      if (this.parts[0].length < 4) this.join()
      const len = this.parts[0].readUInt32LE(0)
      if (len > MAX_FRAME) throw new Error('trame trop longue')
      if (this.size < 4 + len) return out
      const all = this.join()
      out.push(all.subarray(4, 4 + len))
      const rest = all.subarray(4 + len)
      this.parts = rest.length ? [rest] : []
      this.size = rest.length
    }
  }

  private join(): Buffer {
    if (this.parts.length > 1) this.parts = [Buffer.concat(this.parts)]
    return this.parts[0]
  }
}

export interface LinkHandlers {
  ask: (channel: string, args: unknown[]) => unknown
  say: (channel: string, args: unknown[]) => void
  close: () => void
}

export class Link {
  private reader = new FrameReader()
  private waiting = new Map<number, { ok: (v: unknown) => void; no: (e: Error) => void }>()
  private seq = 0
  open = true

  constructor(private socket: Socket, private on: LinkHandlers, early?: Buffer) {
    socket.on('data', (c: Buffer) => this.feed(c))
    socket.on('error', () => this.close()) // l'autre côté est parti : traité comme une fermeture
    socket.on('close', () => this.close())
    if (early?.length) this.feed(early)
  }

  ask(channel: string, args: unknown[]): Promise<unknown> {
    if (!this.open) return Promise.reject(new Error('lien fermé'))
    const id = ++this.seq
    return new Promise((ok, no) => {
      this.waiting.set(id, { ok, no })
      try {
        this.write(['ask', id, channel, args])
      } catch (e) {
        this.waiting.delete(id)
        no(e as Error)
      }
    })
  }

  say(channel: string, args: unknown[]): void {
    if (this.open) this.write(['say', channel, args])
  }

  close(): void {
    if (!this.open) return
    this.open = false
    this.socket.destroy()
    for (const w of this.waiting.values()) w.no(new Error('lien fermé'))
    this.waiting.clear()
    this.on.close()
  }

  private write(f: Frame): void {
    this.socket.write(pack(f))
  }

  private feed(chunk: Buffer): void {
    try {
      for (const body of this.reader.push(chunk)) this.take(unpack(body) as Frame)
    } catch (e) {
      console.error('[partie 2] tuyau illisible', e)
      this.close()
    }
  }

  private take(f: Frame): void {
    if (f[0] === 'ask') return void this.answer(f[1], f[2], f[3])
    if (f[0] === 'say') {
      try {
        this.on.say(f[1], f[2])
      } catch (e) {
        console.error('[partie 2]', f[1], e)
      }
      return
    }
    const w = this.waiting.get(f[1])
    this.waiting.delete(f[1])
    if (f[0] === 'ok') w?.ok(f[2])
    else w?.no(new Error(f[2]))
  }

  private async answer(id: number, channel: string, args: unknown[]): Promise<void> {
    let f: Buffer
    try {
      f = pack(['ok', id, await this.on.ask(channel, args)])
    } catch (e) {
      f = pack(['no', id, e instanceof Error ? e.message : String(e)])
    }
    if (this.open) this.socket.write(f)
  }
}

// Premier message du moteur : la clé reçue à son lancement. Rien n'est lu d'un programme qui ne la connaît pas.
export function waitToken(socket: Socket, token: Buffer, ms = 5000): Promise<Buffer> {
  return new Promise((ok, no) => {
    let got = Buffer.alloc(0)
    const end = (e?: Error): void => {
      clearTimeout(timer)
      socket.off('data', onData)
      socket.off('close', onClose)
      if (e) {
        socket.destroy()
        no(e)
      } else ok(got.subarray(TOKEN_BYTES))
    }
    const onData = (c: Buffer): void => {
      got = Buffer.concat([got, c])
      if (got.length < TOKEN_BYTES) return
      socket.pause() // la suite est relue par Link
      end(timingSafeEqual(got.subarray(0, TOKEN_BYTES), token) ? undefined : new Error('clé refusée'))
    }
    const onClose = (): void => end(new Error('lien fermé'))
    const timer = setTimeout(() => end(new Error('pas de clé')), ms)
    socket.on('error', () => socket.destroy())
    socket.on('data', onData)
    socket.on('close', onClose)
  })
}
