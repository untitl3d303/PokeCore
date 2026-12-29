// Séquences d'effets « SESD » (a/0/8/8 et a/1/2/1) : en-tête de 16 octets (magique, version 3, 0, durée en images à
// 30 par seconde), puis des enregistrements {début, fin, objet u16, parent u16, drapeau u16, numéro u16, paramètres}
// terminés par -1. La taille des paramètres ne dépend que du numéro : tailles relevées sur la ROM, les 1237 entrées
// de a/0/8/8 se lisent jusqu'au dernier octet avec cette table.
export const SESD_MAGIC = 0x44534553

const SIZES_TEXT =
  '1:28 2:44 3:4 4:0 5:20 6:24 7:16 8:32 9:8 a:8 b:4 c:4 d:8 e:12 f:16 10:28 11:8 12:8 13:8 14:4 15:8 16:36 17:8 18:76 ' +
  '19:4 1a:28 1b:4 1c:12 1d:4 1e:20 1f:12 21:36 22:60 23:44 24:4 25:16 27:8 28:16 29:44 2a:24 2b:72 2c:52 2d:4 2e:4 ' +
  '2f:12 30:4 32:20 33:0 34:0 35:16 36:44 37:24 38:36 39:16 3a:16 3b:16 3d:72 3e:32 3f:76 40:4 43:20 45:16 46:8 47:0 ' +
  '48:16 49:44 4a:24 4b:16 4c:16 4d:16 4f:4 50:72 51:32 52:84 54:4 55:4 56:52 57:20 58:12 5a:8 5b:40 5c:44 5e:20 ' +
  '60:28 61:8 62:8 63:8 64:8 65:4 67:24 68:24 69:4 6a:16 6b:24 6c:24 6d:20 6e:20 6f:16 70:16 71:4 72:8 74:12 75:4 ' +
  '76:4 77:4 78:8 7a:20 7b:16 7c:8 7d:4 7e:16 7f:12 80:20 81:12 82:12 83:20 85:80 86:72 87:16 88:44 89:24 8a:16 ' +
  '8b:16 8c:16 8d:24 8e:24 8f:24 90:28 91:24 92:80 93:80 94:20 95:4 96:12 98:20 99:8 9a:20 9b:8 9c:4 9d:4 9e:8 ' +
  '9f:12 a1:12 a2:8 a3:8 a6:8 a7:8 a8:0 a9:4 aa:0 ab:4 ac:8 ad:8 ae:8 af:8 b0:48 b1:4 b2:8 b3:4 b4:4 b5:4 b6:4 ' +
  'b7:4 ba:4 bb:8 bc:0 be:20 bf:0'

export const COMMAND_SIZES: ReadonlyMap<number, number> = new Map(
  SIZES_TEXT.split(' ').map((p) => {
    const [code, size] = p.split(':')
    return [parseInt(code, 16), Number(size)]
  })
)

export interface Command {
  start: number
  end: number
  /** numéro de l'objet visé (chaque genre de commande a ses propres numéros) */
  object: number
  /** objet parent (accroche à un os de modèle) */
  parent: number
  flag: number
  code: number
  /** paramètres bruts */
  data: Uint8Array
}

export interface Sequence {
  duration: number
  commands: Command[]
  /** null si tout a été lu ; sinon la raison de l'arrêt */
  error: string | null
}

export function parseSequence(bytes: Uint8Array): Sequence {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (bytes.length < 16 || view.getUint32(0, true) !== SESD_MAGIC) return { duration: 0, commands: [], error: 'pas une séquence SESD' }
  const duration = view.getUint32(12, true)
  const commands: Command[] = []
  let at = 16
  for (;;) {
    if (at + 4 <= bytes.length && view.getInt32(at, true) === -1) return { duration, commands, error: null }
    if (at + 16 > bytes.length) return { duration, commands, error: `fin inattendue en ${at}` }
    const code = view.getUint16(at + 14, true)
    const size = COMMAND_SIZES.get(code)
    if (size === undefined || at + 16 + size > bytes.length) return { duration, commands, error: `commande ${code.toString(16)} en ${at}` }
    commands.push({
      start: view.getUint32(at, true),
      end: view.getUint32(at + 4, true),
      object: view.getUint16(at + 8, true),
      parent: view.getUint16(at + 10, true),
      flag: view.getUint16(at + 12, true),
      code,
      data: bytes.slice(at + 16, at + 16 + size)
    })
    at += 16 + size
  }
}

/** lecture des paramètres d'une commande */
export function params(c: Command): { int: (word: number) => number; float: (word: number) => number; text: (byte: number) => string } {
  const view = new DataView(c.data.buffer, c.data.byteOffset, c.data.byteLength)
  return {
    int: (w) => (w * 4 + 4 <= c.data.length ? view.getInt32(w * 4, true) : 0),
    float: (w) => {
      const v = w * 4 + 4 <= c.data.length ? view.getFloat32(w * 4, true) : 0
      return Number.isFinite(v) ? v : 0
    },
    text: (from) => {
      let s = ''
      for (let i = from; i < c.data.length && c.data[i]; i++) s += String.fromCharCode(c.data[i])
      return s
    }
  }
}
