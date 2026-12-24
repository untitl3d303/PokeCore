// Voltorbataille : images, textes, tables de tirage et bruits lus dans la ROM HeartGold.
// L'archive d'images, les deux tables et la banque de textes sont reconnues à leur forme.
import { type BoardConfig, type VoltorbArt, type VoltorbSprite, type VoltorbTables } from '../../../shared/johtoVoltorb'
import { unpacked, type NdsRom } from '../ndsRom'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { parseNarc } from '../narc'
import { readGen4Text } from '../gen4/gen4Text'
import { openGen4Sound } from '../gen4/gen4Sound'
import { readNanr } from '../gen4/gen4BattleTrainers'
import { canvas, cellImage, chars, drawScreen, drawTile, palette, pngUrl, readScreen, type Img, type Screen, type TilePaint } from '../gen4/gen4UiGfx'

// types des 18 fichiers de l'archive, dans l'ordre
const SHAPE = 'RLCN RLCN RGCN RGCN RCSN RCSN RCSN RCSN RCSN RCSN RLCN RGCN RECN RNAN RLCN RGCN RECN RNAN'.split(' ')

export function voltorbArchive(rom: NdsRom): Buffer[] | null {
  for (const [name, [from, to]] of rom.files) {
    if (!name.startsWith('a/') || to - from > 300000 || rom.read(from, 4).toString('latin1') !== 'NARC') continue
    const files = parseNarc(rom.read(from, to - from))
    if (files.length !== SHAPE.length) continue
    try {
      if (files.every((f, i) => unpacked(f).toString('latin1', 0, 4) === SHAPE[i])) return files
    } catch {
      // fichier illisible : ce n'est pas elle
    }
  }
  return null
}

// 8 niveaux de 10 grilles : deux fois cinq mêmes contenus, et le gain possible monte du début à la fin
function readConfigs(b: Buffer, at: number): BoardConfig[] | null {
  let best = 0
  const out: BoardConfig[] = []
  for (let i = 0; i < 80; i++) {
    const [voltorbs, twos, threes, free] = b.subarray(at + i * 4, at + i * 4 + 4)
    if (voltorbs < 6 || voltorbs > 13 || twos > 9 || threes > 7 || (free & 15) > 8 || free >> 4 > 8) return null
    if (i % 10 < 5) {
      const pay = 2 ** twos * 3 ** threes
      if (pay <= best) return null
      best = pay
    } else if ([voltorbs, twos, threes].some((v, k) => v !== b[at + (i - 5) * 4 + k])) return null
    out.push({ voltorbs, twos, threes, rowFree: free & 15, totalFree: free >> 4 })
  }
  return out
}

// ligne r : seuils 10, 20… 100 sur les grilles du niveau 8 - r, zéro ailleurs
const isOdds = (b: Buffer, at: number): boolean => {
  for (let i = 0; i < 640; i++) {
    const k = (i % 80) - (7 - Math.floor(i / 80)) * 10
    if (b[at + i] !== (k >= 0 && k < 10 ? (k + 1) * 10 : 0)) return false
  }
  return true
}

export function voltorbTables(rom: NdsRom): VoltorbTables | null {
  for (let id = 0; id < overlayCount(rom); id++) {
    const b = readOverlay(rom, id)
    let odds = -1
    for (let o = 0; o + 640 <= b.length && odds < 0; o++) if (b[o + 70] === 10 && isOdds(b, o)) odds = o
    if (odds < 0) continue
    for (let o = 0; o + 320 <= b.length; o++) {
      const configs = readConfigs(b, o)
      if (configs) return { configs, odds: Array.from({ length: 8 }, (_, r) => [...b.subarray(odds + r * 80, odds + r * 80 + 80)]) }
    }
  }
  return null
}

export function voltorbTexts(rom: NdsRom): string[] | null {
  for (const bank of rom.narc('msgdata/pl_msg.narc')) {
    if (bank.length < 2 || bank.readUInt16LE(0) !== 48) continue
    const t = readGen4Text(bank)
    if (/x1.*x2.*x3/.test(t[2] ?? '')) return t
  }
  return null
}

const png = (i: Img): string => pngUrl(i).split(',')[1]
const block = (p: TilePaint, w: number, h: number, entry: (x: number, y: number) => number): string => {
  const out = canvas(w * 8, h * 8)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) drawTile(out, p, entry(x, y), x * 8, y * 8)
  return png(out)
}
const ten = <T>(f: (n: number) => T): T[] => Array.from({ length: 10 }, (_, n) => f(n))

/** Banque de couleurs du premier morceau d'une pose (le lecteur commun ne la garde pas). */
function cellBank(cells: Buffer, index: number): number {
  const raw = unpacked(cells)
  const at = 24 + raw.readUInt32LE(28)
  const stride = raw.readUInt16LE(26) & 1 ? 16 : 8
  const oams = at + raw.readUInt16LE(24) * stride
  return raw.readUInt16LE(oams + raw.readUInt32LE(at + index * stride + 4) + 4) >> 12
}

export function johtoVoltorbArt(rom: NdsRom): { art: VoltorbArt; tables: VoltorbTables } | null {
  const files = voltorbArchive(rom)
  const tables = voltorbTables(rom)
  const texts = voltorbTexts(rom)
  if (!files || !tables || !texts) return null
  const low: TilePaint = { chars: chars(files[2]), pal: palette(files[0]) }
  const high: TilePaint = { chars: chars(files[3]), pal: palette(files[1]) }
  const screen = (i: number, p: TilePaint, s: Screen = readScreen(files[i])): string => png(drawScreen(canvas(256, 192), s, p))
  // compteurs du haut : les « 00000 » dessinés d'avance sont recouverts par la case vide voisine
  const top = readScreen(files[6])
  const blank = top.at(20, 14)
  const inDigits = (x: number, y: number): boolean => x >= 21 && x < 31 && ((y >= 14 && y < 18) || (y >= 19 && y < 23))
  const obj = palette(files[10])
  const anims = readNanr(files[13])
  const sprite = (pose: number): VoltorbSprite => {
    const i = cellImage(files[12], files[11], obj, pose, cellBank(files[12], pose))
    return { png: png(i), x: i.x, y: i.y }
  }
  const still = (anim: number): VoltorbSprite => sprite(anims[anim].frames[anims[anim].frames.length - 1].pose)
  const moving = (anim: number): VoltorbSprite[] => anims[anim].frames.filter((f) => f.pose > 0).map((f) => sprite(f.pose))
  const card = (base: number): string => block(low, 3, 3, (x, y) => base + y * 32 + x)
  const sound = openGen4Sound(rom)
  const se = (name: string): number => sound?.id(name) ?? -1
  return {
    tables,
    art: {
      bottom: screen(4, low),
      top: screen(6, high, { ...top, at: (x, y) => (inDigits(x, y) ? blank : top.at(x, y)) }),
      pages: [8, 7, 9].map((i) => screen(i, high)),
      // rangées de tuiles de l'archive : Voltorbe, 1, 2, 3 (face, puis à moitié retournée 0x60 plus loin)
      face: [0x0b, 0x14, 0x11, 0x0e].map(card),
      tilted: [0x6b, 0x74, 0x71, 0x6e].map(card),
      turn: [119, 26].map(card),
      points: ten((n) => block(low, 1, 1, () => 1 + n)),
      bombs: ten((n) => block(low, 1, 2, (_, y) => 203 + n + y * 32)),
      coins: ten((n) => block(high, 2, 4, (x, y) => 0xa0 + y * 32 + x + 2 * n)),
      marks: [0, 1, 2, 3].map((m) => block(low, 1, 1, () => 0x21 + m)),
      sprites: { cursor: still(18), memoButton: still(5), quitButton: still(2), memoPanel: still(20), memoBack: still(16) },
      toggles: [12, 15, 14, 13, 8, 11, 10, 9].map(still),
      spark: moving(0),
      boom: moving(1),
      texts,
      sounds: {
        select: se('SEQ_SE_DP_SELECT'), decide: se('SEQ_SE_DP_DECIDE'), no: se('SEQ_SE_DP_BOX03'), memo: se('SEQ_SE_DP_BOX01'),
        turn: se('SEQ_SE_GS_PANERU_MEKURU'), bomb: se('SEQ_SE_GS_COIN_HAZURE'), count: se('SEQ_SE_GS_OKOZUKAI'),
        pay: se('SEQ_SE_GS_COIN_PAYOUT_ONE'), payEnd: se('SEQ_SE_GS_COIN_PAYOUT_LAST'), up: se('SEQ_SE_GS_SLOT01'),
        down: se('SEQ_SE_GS_SLOT03'), alert: se('SEQ_ME_CARDGAME1'), lost: se('SEQ_ME_CARDGAME2'), won: se('SEQ_ME_MUSHITORI3')
      }
    }
  }
}
