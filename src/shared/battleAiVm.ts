import type { AiData } from './battleAiData'

// Interpréteur des scripts d'IA de combat lus dans la ROM (voir gbaAi.ts). Pur : il ne connaît pas Showdown ;
// l'état du combat arrive par AiBattler / AiContext (rempli par src/main/battleAi.ts).
// Sémantique des commandes : reprise de la liste de la série (numéros et tailles vérifiés sur la ROM).
export const DEFAULT_SCORE = 100

export interface AiBattler {
  hp: number
  maxHp: number
  level: number
  types: number[] // numéros de type du jeu (1 ou 2)
  ability: number
  status1: number
  status2: number
  status3: number
  stages: number[] // niveaux de stats 0 à 12 (6 = normal) : index 1 Atq, 2 Déf, 3 Vit, 4 AtqSpé, 5 DéfSpé, 6 Préc, 7 Esq
  moves: number[] // numéros d'attaques du jeu (0 = case vide)
  lastMove: number
  holdEffect: number
  gender: number // 0 mâle, 0xFE femelle, 0xFF sans sexe
  firstTurn: boolean
  stockpile: number
  protectUses: number
  taunted: boolean
  anyDisabled: boolean
  anyEncored: boolean
  currMoveDisabled: boolean
  usedItem: number
  speed: number
  alive: number // monstre de l'équipe encore en état de se battre et pas au combat
  partyStatus1: number[] // statuts des monstres vivants de l'équipe (pour if_status_in_party)
}

export interface AiContext {
  user: AiBattler
  target: AiBattler
  userSide: number // statuts du côté (Mur Lumière, Protection...)
  targetSide: number
  turn: number
  weather: number | null // 0 soleil, 1 pluie, 2 tempête de sable, 3 grêle ; null = aucun
  double: boolean
  random: () => number // 0 à 255
  // dégâts estimés (avec le hasard simulé) de l'attaque `move` du lanceur sur la cible (0 si l'attaque ne fait pas de dégâts)
  damage: (move: number) => number
  // efficacité de l'attaque `move` du lanceur sur la cible : 0, 10, 20, 40, 80, 160 (x0, x1/4, x1/2, x1, x2, x4)
  effectiveness: (move: number) => number
  usable: boolean[] // 4 cases : l'attaque peut-elle être choisie (PP, entrave...)
}

const BYTE_TYPE = { target1: 0, user1: 1, target2: 2, user2: 3, move: 4 }

class Rom {
  private bytes: Uint8Array
  constructor(private data: AiData) {
    this.bytes = Uint8Array.from(atob(data.scriptBytes), (c) => c.charCodeAt(0))
  }
  u8(addr: number): number {
    return this.bytes[addr - this.data.scriptBase] ?? 0
  }
  u16(addr: number): number {
    return this.u8(addr) | (this.u8(addr + 1) << 8)
  }
  u32(addr: number): number {
    return (this.u16(addr) | (this.u16(addr + 2) << 16)) >>> 0
  }
  ptr(addr: number): number {
    return this.u32(addr) - 0x08000000
  }
}

// Exécute un script pour l'attaque `moveIndex` à partir de la note `startScore` et renvoie la nouvelle note (jamais négative).
function runScript(data: AiData, rom: Rom, ctx: AiContext, start: number, moveIndex: number, startScore: number): number {
  const move = ctx.user.moves[moveIndex]
  const mv = data.moves[move]
  let score = startScore
  let result = 0
  let pc = start
  const stack: number[] = []
  const b = (who: number): AiBattler => (who === 1 ? ctx.user : ctx.target)
  const jump = (to: number): void => {
    pc = to
  }
  for (let steps = 0; steps < 5000; steps++) {
    const op = rom.u8(pc)
    const size = data.cmdSizes[op] ?? 1
    const a1 = rom.u8(pc + 1)
    const next = pc + size
    const tgt = rom.ptr(pc + size - 4) // adresse de saut (dernier opérande des commandes à saut)
    let cond: boolean | null = null
    switch (op) {
      case 0x00: cond = ctx.random() < a1; break
      case 0x01: cond = ctx.random() > a1; break
      case 0x02: cond = ctx.random() === a1; break
      case 0x03: cond = ctx.random() !== a1; break
      case 0x04: score = Math.max(0, score + ((a1 << 24) >> 24)); pc = next; continue
      case 0x05: case 0x06: case 0x07: case 0x08: {
        const bt = b(a1)
        const pct = Math.floor((100 * bt.hp) / Math.max(1, bt.maxHp))
        const v = rom.u8(pc + 2)
        cond = op === 5 ? pct < v : op === 6 ? pct > v : op === 7 ? pct === v : pct !== v
        break
      }
      case 0x09: case 0x0a: case 0x0b: case 0x0c: case 0x0d: case 0x0e: {
        const bt = b(a1)
        const field = op <= 0x0a ? bt.status1 : op <= 0x0c ? bt.status2 : bt.status3
        const has = (field & rom.u32(pc + 2)) !== 0
        cond = op % 2 === 1 ? has : !has
        break
      }
      case 0x0f: case 0x10: {
        const has = ((a1 === 1 ? ctx.userSide : ctx.targetSide) & rom.u32(pc + 2)) !== 0
        cond = op === 0x0f ? has : !has
        break
      }
      case 0x11: cond = result < a1; break
      case 0x12: cond = result > a1; break
      case 0x13: case 0x26: cond = result === a1; break
      case 0x14: case 0x27: cond = result !== a1; break
      case 0x15: cond = result < rom.u8(rom.ptr(pc + 1)); break
      case 0x16: cond = result > rom.u8(rom.ptr(pc + 1)); break
      case 0x17: cond = result === rom.u8(rom.ptr(pc + 1)); break
      case 0x18: cond = result !== rom.u8(rom.ptr(pc + 1)); break
      case 0x19: cond = move === rom.u16(pc + 1); break
      case 0x1a: cond = move !== rom.u16(pc + 1); break
      case 0x1b: case 0x1c: {
        let p = rom.ptr(pc + 1)
        let found = false
        while (rom.u8(p) !== 0xff) if (rom.u8(p++) === result) found = true
        cond = op === 0x1b ? found : !found
        break
      }
      case 0x1d: case 0x1e: {
        let p = rom.ptr(pc + 1)
        let found = false
        while (rom.u16(p) !== 0xffff) {
          if (rom.u16(p) === result) found = true
          p += 2
        }
        cond = op === 0x1d ? found : !found
        break
      }
      case 0x1f: cond = ctx.user.moves.some((m) => m > 0 && (data.moves[m]?.power ?? 0) > 0); break
      case 0x20: cond = !ctx.user.moves.some((m) => m > 0 && (data.moves[m]?.power ?? 0) > 0); break
      case 0x21: result = ctx.turn; break
      case 0x22: {
        const t = a1 === BYTE_TYPE.target1 ? ctx.target.types[0] : a1 === BYTE_TYPE.user1 ? ctx.user.types[0] : a1 === BYTE_TYPE.target2 ? (ctx.target.types[1] ?? ctx.target.types[0]) : a1 === BYTE_TYPE.user2 ? (ctx.user.types[1] ?? ctx.user.types[0]) : (mv?.type ?? 0)
        result = t
        break
      }
      case 0x23: result = mv?.power ?? 0; break
      case 0x25: result = b(a1).lastMove; break
      case 0x28: case 0x29: {
        const ps = (mv?.priority ?? 0) * 1000 + ctx.user.speed
        const first = ps > ctx.target.speed ? 0 : ps < ctx.target.speed ? 1 : ctx.random() < 128 ? 0 : 1
        cond = op === 0x28 ? first === a1 : first !== a1
        break
      }
      case 0x2c: result = b(a1).alive; break
      case 0x2d: result = move; break
      case 0x2e: result = mv?.effect ?? 0; break
      case 0x2f: result = b(a1).ability; break
      case 0x31: cond = ctx.effectiveness(move) === a1; break
      case 0x34: cond = b(a1).partyStatus1.some((s) => (s & rom.u32(pc + 2)) !== 0); break
      case 0x35: cond = !b(a1).partyStatus1.some((s) => (s & rom.u32(pc + 2)) !== 0); break
      case 0x36: if (ctx.weather !== null) result = ctx.weather; break
      case 0x37: cond = (mv?.effect ?? 0) === a1; break
      case 0x38: cond = (mv?.effect ?? 0) !== a1; break
      case 0x39: case 0x3a: case 0x3b: case 0x3c: {
        const lvl = b(a1).stages[rom.u8(pc + 2)] ?? 6
        const v = rom.u8(pc + 3)
        cond = op === 0x39 ? lvl < v : op === 0x3a ? lvl > v : op === 0x3b ? lvl === v : lvl !== v
        break
      }
      case 0x3d: case 0x3e: {
        const dmg = (mv?.power ?? 0) < 2 ? -1 : ctx.damage(move)
        cond = dmg < 0 ? false : op === 0x3d ? dmg >= ctx.target.hp : dmg < ctx.target.hp
        break
      }
      case 0x3f: cond = b(a1).moves.includes(rom.u16(pc + 2)); break
      case 0x40: cond = !b(a1).moves.includes(rom.u16(pc + 2)); break
      case 0x41: case 0x42: {
        const has = b(a1).moves.some((m) => m > 0 && data.moves[m]?.effect === rom.u8(pc + 2))
        cond = op === 0x41 ? has : !has
        break
      }
      case 0x43: cond = rom.u8(pc + 2) === 0 ? b(a1).anyDisabled : b(a1).anyEncored; break
      case 0x44: cond = ctx.user.currMoveDisabled; break
      case 0x48: result = b(a1).holdEffect; break
      case 0x49: result = b(a1).gender; break
      case 0x4a: result = b(a1).firstTurn ? 1 : 0; break
      case 0x4b: result = b(a1).stockpile; break
      case 0x4c: result = ctx.double ? 1 : 0; break
      case 0x4d: result = b(a1).usedItem; break
      case 0x4e: result = data.moves[result]?.type ?? 0; break
      case 0x4f: result = data.moves[result]?.power ?? 0; break
      case 0x50: result = data.moves[result]?.effect ?? 0; break
      case 0x51: result = b(a1).protectUses; break
      case 0x58: stack.push(next); jump(tgt); continue
      case 0x59: jump(tgt); continue
      case 0x5a: {
        const ret = stack.pop()
        if (ret === undefined) return score
        jump(ret)
        continue
      }
      case 0x5b: {
        const u = ctx.user.level
        const t = ctx.target.level
        cond = a1 === 0 ? u > t : a1 === 1 ? t > u : u === t
        break
      }
      case 0x5c: cond = ctx.target.taunted; break
      case 0x5d: cond = !ctx.target.taunted; break
      case 0x24: result = howPowerful(data, ctx, move); break
      // Émeraude : is_of_type (1 si le monstre a ce type), check_ability (1 si c'est son talent) ; if_target_is_ally,
      // if_flash_fired, if_holds_item : la cible est toujours un adversaire, Torche et objet précis non suivis -> pas de saut
      case 0x5f: result = b(a1).types.includes(rom.u8(pc + 2)) ? 1 : 0; break
      case 0x60: result = b(a1).ability === rom.u8(pc + 2) ? 1 : 0; break
      default: break // commandes sans effet ici (sécurité, itinérant, vides) : on passe
    }
    if (cond === true) jump(tgt)
    else pc = next
  }
  return score
}

// 0 = attaque sans intérêt, 1 = pas la plus forte, 2 = la plus forte (parmi les attaques de dégâts du lanceur).
function howPowerful(data: AiData, ctx: AiContext, move: number): number {
  const power = data.moves[move]?.power ?? 0
  if (power < 2) return 0
  const mine = ctx.damage(move)
  const best = Math.max(0, ...ctx.user.moves.filter((m) => m > 0 && (data.moves[m]?.power ?? 0) > 1).map((m) => ctx.damage(m)))
  return mine >= best ? 2 : 1
}

// Notes de chaque attaque : 0 = ne sera jamais choisie. Exécute les scripts des drapeaux d'IA (un par bit) pour chaque attaque utilisable.
export function aiScores(data: AiData, flags: number, ctx: AiContext): number[] {
  const rom = new Rom(data)
  const scores: number[] = ctx.user.moves.map((m, i) => (m > 0 && ctx.usable[i] ? DEFAULT_SCORE : 0))
  for (let bit = 0; bit < 32; bit++) {
    if (!((flags >>> bit) & 1)) continue
    const start = data.scriptTable[bit] + 0
    for (let i = 0; i < scores.length; i++) {
      if (scores[i] === 0) continue
      scores[i] = runScript(data, rom, ctx, start, i, scores[i])
    }
  }
  return scores
}

// Choix final : la meilleure note, au hasard parmi les ex æquo ; -1 s'il n'y a aucune attaque jouable.
export function chooseMove(scores: number[], rand: () => number): number {
  const best = Math.max(...scores)
  if (best <= 0) return -1
  const top = scores.map((s, i) => (s === best ? i : -1)).filter((i) => i >= 0)
  return top[Math.floor(rand() * top.length)]
}
