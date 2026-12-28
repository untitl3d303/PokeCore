// Commandes d'un fichier de scripts DS -> instructions du moteur (shared/scriptVm), bloc par bloc (un bloc par départ
// ou cible de saut, jusqu'à la fin du flux). Commande pas encore faisable : le script s'arrête proprement là.
import { ROM_BASE, type IrInstr, type ScriptIR } from '../../../shared/scriptIr'
import { SINNOH_BADGE, SINNOH_PARTNER, sinnohFlag, sinnohVar } from '../../../shared/sinnohFlags'
import { movementBytes } from './gen4ScriptMoves'
import { jumpTarget, readCommand, readMovements, scriptEntries, CMD_MOVE, type Command } from './gen4Scripts'
import type { ScriptRange } from './gen4ScriptRanges'
import { engineText, signText } from './gen4ScriptText'
import { translateExtra } from './ops'
import type { Gen4Items } from './gen4Items'

const TEXT_BASE = 0x10000000
export const NAMES_BASE = 0x0fff0000
const TRAINER_BEATEN = 0x40000 // drapeaux « dresseur battu » de Sinnoh

export const scriptPtr = (file: number, at: number): number => ROM_BASE + file * 0x10000 + at
export const textPtr = (bank: number, i: number): number => ROM_BASE + TEXT_BASE + bank * 0x10000 + i

export interface Sources {
  phoneRow?: (contact: number) => number[] | null // HeartGold : équipes de revanche d'un numéro
  read?: (buf: Buffer, at: number) => Command | null // lecteur d'une commande (HeartGold : le sien)
  friendPair?: (bank: number, boy: number, girl: number) => boolean // HeartGold : ces deux phrases changent avec l'ami
  stdMsg?: () => number[] // HeartGold : banques de texte communes, par rang
  version?: number // HeartGold : 7, SoulSilver : 8 (la valeur que les scripts demandent)
  file: (n: number) => Buffer
  texts: (bank: number) => string[]
  ranges: ScriptRange[]
  trainerText?: (trainer: number, types: number[]) => string | null
  // Ligue : 1 = Conseil 4 (hall remis à zéro après une défaite), 2 = Maître (après défaite et après victoire), puis les drapeaux
  league?: (trainer: number) => number[]
  items?: () => Gen4Items & { placeOf: (zone: number) => number | null } // objets, boutiques, banques des « noms de »
  origin?: (zone: number) => { x: number; z: number } // coin d'une zone dans sa matrice (positions des scripts)
}

interface Block {
  file: number
  at: number
  bank: number
  common: boolean // script commun : sa fin rend la main à celui qui l'a appelé
}

// Un même endroit se compile à part, sous un fichier virtuel distinct, quand il est appelé (sa fin rend la main au lieu
// de tout arrêter).
const CALLED_FILES = 6000
const blockKey = (b: Block): number => (b.file + (b.common ? CALLED_FILES : 0)) * 0x10000 + b.at

// Commandes sans effet utile ici : sons, caméra, écrans de fondu, portes, argent affiché, journal, réglages d'objets...
const IGNORED = new Set<number>([
  0x15, 0x33, 0x38, 0x39, 0x3c, 0x62, 0x63, 0x66, 0x67, 0x6a, 0x6b, 0x6c, 0x6d, 0x6e, 0x72, 0x73, 0x74, 0x75, 0x76, 0x77,
  0xa1, 0xbc, 0xbd, 0xc5, 0xc8, 0xcb, 0xcc, 0x118, 0x14c, 0x186, 0x188, 0x1cd, 0x13a, 0x13b, 0x1f9, 0x33a, 0x260, 0x30a, 0xea
])
for (let c = 0x49; c <= 0x5d; c++) IGNORED.add(c)

export class Compiler {
  readonly ir: ScriptIR = { scripts: {}, texts: {}, std: [], moves: {} }
  readonly unsupported = new Map<number, number>()
  private todo: Block[] = []
  private done = new Set<number>()
  private banks = new Set<number>()

  constructor(private src: Sources, private zone = 0, private playerTalk = false) {
    this.ir.texts[String(NAMES_BASE)] = '{PLAYER}'
    this.ir.texts[String(NAMES_BASE + 1)] = '{RIVAL}'
  }

  /** Compile le script qui commence là, et tout ce qu'il atteint ; rend son adresse. */
  add(b: Block): number {
    this.queue(b)
    while (this.todo.length) this.block(this.todo.pop()!)
    return ROM_BASE + blockKey(b)
  }

  private queue(b: Block): number {
    const key = blockKey(b)
    if (!this.done.has(key)) {
      this.done.add(key)
      this.todo.push(b)
    }
    return ROM_BASE + key
  }

  text(bank: number, i: number): number {
    if (!this.banks.has(bank)) {
      this.banks.add(bank)
      this.src.texts(bank).forEach((t, n) => (this.ir.texts[String(textPtr(bank, n) - ROM_BASE)] = engineText(t)))
    }
    return textPtr(bank, i)
  }

  // Phrase d'un dresseur (type 0 : avant, 1 : défaite...) ; null si la table n'en a pas.
  trainerPtr(trainer: number, type: number): number | null {
    const t = this.src.trainerText?.(trainer, [type])
    if (t == null) return null
    const ptr = textPtr(0xfff, trainer * 16 + type)
    this.ir.texts[String(ptr - ROM_BASE)] = engineText(t)
    return ptr
  }

  private block(b: Block): void {
    const out: IrInstr[] = []
    const buf = this.src.file(b.file)
    const start = blockKey(b)
    for (let at = b.at; ; ) {
      const c = (this.src.read ?? readCommand)(buf, at)
      const flow = c ? this.translate(c, b, buf, out) : 'stop'
      if (flow === 'stop') {
        const cmd = c?.cmd ?? -1
        this.unsupported.set(cmd, (this.unsupported.get(cmd) ?? 0) + 1)
        // le texte déjà dit se lit avant l'arrêt (sinon il se fermait tout seul)
        if (out[out.length - 1]?.[0] === 'message') out.push(['waitbuttonpress'])
        out.push([`ds_${cmd.toString(16)}`], ['closemessage'], ['releaseall'], ['end'])
      }
      if (flow !== undefined || !c) break
      at = c.next
    }
    this.ir.scripts[String(start)] = out
  }

  // Rend undefined (on continue), 'end' (le flux s'arrête là) ou 'stop' (commande pas faisable).
  private translate(c: Command, b: Block, buf: Buffer, out: IrInstr[]): 'end' | 'stop' | undefined {
    const a = c.args
    const v = (i: number): number => sinnohVar(a[i])
    const isVar = (i: number): boolean => a[i] >= 0x4000
    const jump = (): number => this.queue({ ...b, at: jumpTarget(c)! })
    const push = (...ins: IrInstr[]): undefined => void out.push(...ins)
    const msg = (id: number): IrInstr => ['message', this.text(b.bank, id)]
    const set = (i: number, value: number): undefined => push(['setvar', v(i), value])
    // les sujets passent d'abord : ils peuvent remplacer une réponse provisoire d'ici
    const extra = translateExtra({
      c, a, buf, file: b.file, bank: b.bank, common: b.common, zone: this.zone, v, isVar, push, jump,
      text: (bank, i) => this.text(bank, i),
      external: (id) => this.external(id),
      origin: (zone) => this.src.origin?.(zone) ?? { x: 0, z: 0 },
      movement: () => this.movement(b, c, buf),
      items: () => this.src.items?.(),
      stdMsg: this.src.stdMsg,
      version: this.src.version,
      friendPair: this.src.friendPair,
      phoneRow: this.src.phoneRow,
    })
    if (extra !== null) return extra
    switch (c.cmd) {
      case 0x00: case 0x01: return undefined
      case 0x02: out.push([b.common ? 'return' : 'end']); return 'end'
      case 0x317: return push(['setvar', v(0), 0], ['setvar', v(1), 233], ['setvar', v(2), 0]) // hauteur du joueur (Monde Distorsion, 2e sous-sol)
      case 0x03: return push(['delay', a[0] * 2]) // images DS à 30 par seconde
      case 0x11: return push(['compare_var_to_value', v(0), a[1]])
      case 0x12: return push(['compare_var_to_var', v(0), v(1)])
      case 0x14: {
        const to = this.external(a[0])
        return to === null ? 'stop' : push(['call', to])
      }
      case 0x16: out.push(['goto', jump()]); return 'end'
      case 0x1a: return push(['call', jump()])
      case 0x1b: out.push(['return']); return 'end'
      case 0x1c: return push(['goto_if', a[0], jump()])
      case 0x1d: return push(['call_if', a[0], jump()])
      case 0x1e: return push(['setflag', sinnohFlag(a[0])])
      case 0x1f: return push(['clearflag', sinnohFlag(a[0])])
      case 0x20: return push(['checkflag', sinnohFlag(a[0])])
      case 0x23: return isVar(0) ? 'stop' : push(['setflag', TRAINER_BEATEN + a[0]])
      case 0x24: return isVar(0) ? 'stop' : push(['clearflag', TRAINER_BEATEN + a[0]])
      case 0x25: return isVar(0) ? 'stop' : push(['checkflag', TRAINER_BEATEN + a[0]])
      case 0x26: return isVar(1) ? 'stop' : push(['addvar', v(0), a[1]])
      case 0x27: return isVar(1) ? 'stop' : push(['subvar', v(0), a[1]])
      case 0x28: return set(0, a[1])
      case 0x29: return push(['copyvar', v(0), v(1)])
      case 0x2b: case 0x2c: case 0x2f: return push(msg(a[0]))
      case 0x2e: return isVar(0) ? 'stop' : push(msg(a[0]))
      case 0x2d: return push(['dsmsg', v(0), this.text(b.bank, 0)])
      case 0x30: case 0x31: case 0x32: return push(['waitbuttonpress'])
      case 0x34: case 0x35: return push(['closemessage'])
      case 0x36: { // panneau
        const said = msg(a[0])
        const raw = this.src.texts(b.bank)[a[0]]
        if (raw) this.ir.texts[String(textPtr(b.bank, a[0]) - ROM_BASE)] = signText(raw)
        return push(['dssign', a[1], a[2]], said, ['waitbuttonpress'])
      }
      case 0x37: return push(['dssign', a[0], a[1]]) // cadre du panneau qui défile
      case 0x38: case 0x39: return undefined
      case 0x3a: return push(msg(a[0]), ['waitbuttonpress'], ['setvar', v(1), 0]) // panneau qui défile
      case 0x3b: return set(0, 0) // sortie du panneau : fermé
      case 0x3d: return undefined
      case 0x3e: return push(['dsyesno', v(0)])
      case 0x41: case 0x45: return push(['dsmenu', v(4), a[3]])
      case 0x42: return push(['dsentry', a[1], this.text(b.bank, a[0])])
      case 0x29d: return isVar(0) ? 'stop' : push(['dsentry', v(1), this.text(b.bank, a[0])])
      case 0x46: return isVar(0) ? 'stop' : push(['dsentry', v(2), this.text(b.bank, a[0])])
      case 0x43: case 0x47: case 0x48: return push(['dsshow'])
      case 0x5e: {
        const at = this.movement(b, c, buf)
        return at === null ? 'stop' : push(['applymovement', v(0), at])
      }
      case 0x5f: return push(['waitmovement', 0])
      case 0x60: return push(['lockall'])
      case 0x61: return push(['releaseall'])
      case 0x64: return push(['addobject', v(0)])
      case 0x65: return push(['removeobject', v(0)])
      case 0x68: return push(['faceplayer'])
      case 0xcd: return push(['dsbuffer', a[0], ROM_BASE + NAMES_BASE])
      case 0xce: return push(['dsbuffer', a[0], ROM_BASE + NAMES_BASE + 1])
      case 0xd5: return push(['dsnumber', a[0], v(1)])
      case 0xd6: return push(['dspartyname', a[0], v(1)])
      case 0x9a: return push(['dspartymove', v(0), a[1]]) // case du monstre qui connaît l’attaque, 6 = personne
      case 0x119: return set(0, 0) // pas de virus dans le jeu
      case 0x2b7: return set(0, 0) // pas de mauvais œuf
      case 0x201: return set(0, this.zone) // carte actuelle
      case 0x1cf: case 0x1d0: case 0x1d1: // Force, Flash, Anti-Brume : jamais actifs ; les activer n’est pas encore faisable
        return a[0] === 2 ? set(1, 0) : a[0] === 0 ? undefined : 'stop'
      case 0x132: case 0x134: return set(0, 0) // Montre / application : jamais reçues (HeartGold ; Platine passe par ops/story)
      case 0x14d: return push(['dsgender', v(0), ...(this.playerTalk ? [1] : [])])
      case 0x14e: return push(['special', 0]) // soin de toute l'équipe (HealPlayerParty du moteur)
      case 0x157: case 0x159: case 0x15e: return set(0, 0) // dex, chaussures de course, sac : jamais donnés
      case 0xe5: { // combat de dresseur lancé par le script, puis sa phrase de défaite
        out.push(['dsbattle', v(0), v(1), ...(isVar(0) ? [] : (this.src.league?.(a[0]) ?? []))])
        const ptr = isVar(0) ? null : this.trainerPtr(a[0], 1)
        return ptr === null ? undefined : push(['message', ptr], ['waitbuttonpress'], ['closemessage'])
      }
      case 0xeb: case 0x14b: out.push(['end']); return 'end' // retour au Centre : déjà fait par l'hôte
      case 0xec: return set(0, 1) // gagné : sinon le script s'est arrêté au combat
      case 0xed: return set(0, 0)
      case 0x124: return push(['dswild', v(0), v(1), 0])
      case 0x2bd: return push(['dswild', v(0), v(1), 1])
      case 0x314: return push(['dsresult', v(0)])
      case 0x15b: return push(['dsbadge', v(0), v(1)])
      case 0x160: return push(['dsflag', v(0), SINNOH_PARTNER]) // un personnage accompagne-t-il le joueur ?
      case 0x161: return push(['setflag', SINNOH_PARTNER]) // il suit : combats sauvages à deux
      case 0x162: return push(['clearflag', SINNOH_PARTNER])
      case 0x15c: return isVar(0) ? 'stop' : push(['setflag', SINNOH_BADGE + a[0]])
      case 0x15d: return push(['dsbadges', v(0)])
      case 0x166: return set(0, 0) // partie non finie
      case 0xc7: return set(0, 0) // pas de vélo
      case 0x1b6: return push(['dstime', v(0)])
      case 0x1b7: case 0x1b8: return push(['dsrandom', v(0), v(1)])
      case 0x1bd: return push(['dsfacing', v(0)])
      case 0x19a: case 0x177: return push(['dspartysize', v(0)])
      case 0x2be: return set(0, 0) // carte de dresseur de départ
    }
    return IGNORED.has(c.cmd) && c.cmd !== CMD_MOVE ? undefined : 'stop'
  }

  private movement(b: Block, c: Command, buf: Buffer): number | null {
    const list = readMovements(buf, jumpTarget(c)!)
    if (!list) return null
    const at = scriptPtr(b.file, jumpTarget(c)!)
    this.ir.moves![String(at - ROM_BASE)] = movementBytes(list)
    return at
  }

  // Script commun par son numéro ; null si c'est un script de zone, de dresseur ou d'objet.
  private external(id: number): number | null {
    const r = this.src.ranges.find((x) => id >= x.from)
    if (!r || (r.from >= 3000 && r.from < 9000)) return null
    const entry = this.entryOf(r.file, id - r.from)
    return entry === null ? null : this.queue({ file: r.file, at: entry, bank: r.bank, common: true })
  }

  private entryOf(file: number, index: number): number | null {
    const entries = scriptEntries(this.src.file(file))
    return entries?.[index] ?? null
  }
}
