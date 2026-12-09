import type { Reader } from './gbaMaps'

// Décodeur des scripts d'événements de la ROM (langage d'octets des jeux GBA).
// Disposition d'une commande : b = octet, h = mot de 16 bits, w = mot de 32 bits, p = pointeur (doit être valide), q = pointeur ou 0 (0 = « le texte déjà chargé »).
// La numérotation vient de la série ; elle est vérifiée sur la ROM par scripts/diagScripts.mjs (voir le rapport).

const MASTER = [
  'nop:', 'nop1:', 'end:', 'return:', 'call:p', 'goto:p', 'goto_if:bp', 'call_if:bp', 'gotostd:b', 'callstd:b',
  'gotostd_if:bb', 'callstd_if:bb', 'gotoram:', 'killscript:', 'setmysteryeventstatus:b', 'loadword:bw', 'loadbyte:bb',
  'setptr:bp', 'loadbytefromptr:bp', 'setptrbyte:bp', 'copylocal:bb', 'copybyte:ww', 'setvar:hh', 'addvar:hh',
  'subvar:hh', 'copyvar:hh', 'setorcopyvar:hh', 'compare_local_to_local:bb', 'compare_local_to_value:bb',
  'compare_local_to_ptr:bp', 'compare_ptr_to_local:pb', 'compare_ptr_to_value:pb', 'compare_ptr_to_ptr:pp',
  'compare_var_to_value:hh', 'compare_var_to_var:hh', 'callnative:p', 'gotonative:p', 'special:h', 'specialvar:hh',
  'waitstate:', 'delay:h', 'setflag:h', 'clearflag:h', 'checkflag:h', 'initclock:', 'dotimebasedevents:', 'gettime:',
  'playse:h', 'waitse:', 'playfanfare:h', 'waitfanfare:', 'playbgm:hb', 'savebgm:h', 'fadedefaultbgm:', 'fadenewbgm:h',
  'fadeoutbgm:b', 'fadeinbgm:b', 'warp:bbbhh', 'warpsilent:bbbhh', 'warpdoor:bbbhh', 'warphole:bb', 'warpteleport:bbbhh',
  'setwarp:bbbhh', 'setdynamicwarp:bbbhh', 'setdivewarp:bbbhh', 'setholewarp:bb', 'setescapewarp:bbbhh', 'getplayerxy:hh',
  'getpartysize:', 'additem:hh', 'removeitem:hh', 'checkitemspace:hh', 'checkitem:hh', 'checkitemtype:h', 'addpcitem:hh',
  'checkpcitem:hh', 'adddecoration:h', 'removedecoration:h', 'testdecoration:h', 'checkdecor:h',
  'applymovement:hp', 'applymovementat:hpbb', 'waitmovement:h', 'waitmovementat:hbb', 'removeobject:h',
  'removeobjectat:hbb', 'addobject:h', 'addobjectat:hbb', 'setobjectxy:hhh', 'showobjectat:hbb', 'hideobjectat:hbb',
  'faceplayer:', 'turnobject:hb', 'trainerbattle:*', 'trainerbattlebegin:', 'gotopostbattlescript:', 'gotobeatenscript:',
  'checktrainerflag:h', 'settrainerflag:h', 'cleartrainerflag:h', 'setobjectxyperm:hhh', 'copyobjectxytoperm:h',
  'setobjectmovementtype:hb', 'waitmessage:', 'message:q', 'closemessage:', 'lockall:', 'lock:', 'releaseall:',
  'release:', 'waitbuttonpress:', 'yesnobox:bb', 'multichoice:bbbb', 'multichoicedefault:bbbbb', 'multichoicegrid:bbbbb',
  'drawbox:', 'erasebox:bbbb', 'drawboxtext:bbbb', 'showmonpic:hbb', 'hidemonpic:', 'showcontestpainting:b',
  'braillemessage:p', 'givemon:hbhwwb', 'giveegg:h', 'setmonmove:bbh', 'checkpartymove:h', 'bufferspeciesname:bh',
  'bufferleadmonspeciesname:b', 'bufferpartymonnick:bh', 'bufferitemname:bh', 'bufferdecorationname:bh',
  'buffermovename:bh', 'buffernumberstring:bh', 'bufferstdstring:bh', 'bufferstring:bp', 'mart:p',
  'martdecoration:p', 'martdecoration2:p', 'playslotmachine:h', 'setberrytree:bbb', 'choosecontestmon:',
  'startcontest:', 'showcontestresults:', 'contestlinktransfer:', 'random:h', 'addmoney:wb', 'removemoney:wb',
  'checkmoney:wb', 'showmoneybox:bbb', 'hidemoneybox:bb', 'updatemoneybox:bbb', 'getpricereduction:h', 'fadescreen:b',
  'fadescreenspeed:bb', 'setflashlevel:h', 'animateflash:b', 'messageautoscroll:pw', 'dofieldeffect:h',
  'setfieldeffectargument:bh', 'waitfieldeffect:h', 'setrespawn:h', 'checkplayergender:', 'playmoncry:hh',
  'setmetatile:hhhh', 'resetweather:', 'setweather:h', 'doweather:', 'setstepcallback:b', 'setmaplayoutindex:h',
  'setobjectsubpriority:hhb', 'resetobjectsubpriority:hh', 'createvobject:bbhhbb', 'turnvobject:bb', 'opendoor:hh',
  'closedoor:hh', 'waitdooranim:', 'setdooropen:hh', 'setdoorclosed:hh'
]

// Commandes de la ROM au-dessus de la liste de base : leur taille a été devinée par scripts/learnOps.mjs
// (on essaie chaque taille et on garde celle pour laquelle la suite se décode jusqu'au bout). Sens à nommer
// quand le moteur en aura besoin (étape 46). Taille = nombre d'octets d'opérandes.
const EXTRA_SIZES: Record<number, number> = {
  0xb3: 6, 0xb4: 0, 0xb5: 5, 0xb6: 0, 0xb7: 0, 0xb8: 0, 0xc0: 2, 0xc1: 2, 0xc3: 0, 0xc5: 0, 0xc6: 0,
  0xc7: 1, 0xca: 1, 0xcd: 3, 0xcf: 0, 0xd0: 2, 0xd1: 4, 0xdd: 7, 0xdf: 0, 0xe8: 0, 0xf3: 1
}

// Table des commandes de Rouge Feu / Vert Feuille : le NOMBRE d'opérandes de chaque numéro vient du code de la ROM elle-même
// (la fonction de chaque commande est exécutée dans l'émulateur, voir cmdTable.test.ts) ; les noms viennent de la série.
// Les numéros sans nom sûr s'appellent op_xx (leur taille est exacte, leur sens reste à trouver).
const FRLG: string[] = [
  'nop:', 'nop1:', 'end:', 'return:', 'call:p', 'goto:p',
  'goto_if:bp', 'call_if:bp', 'gotostd:b', 'callstd:b', 'gotostd_if:bb', 'callstd_if:bb',
  'gotoram:', 'killscript:', 'setmysteryeventstatus:b', 'loadword:bw', 'loadbyte:bb', 'setptr:bp',
  'loadbytefromptr:bp', 'setptrbyte:bp', 'copylocal:bb', 'copybyte:ww', 'setvar:hh', 'addvar:hh',
  'subvar:hh', 'copyvar:hh', 'setorcopyvar:hh', 'compare_local_to_local:bb', 'compare_local_to_value:bb', 'compare_local_to_ptr:bp',
  'compare_ptr_to_local:pb', 'compare_ptr_to_value:pb', 'compare_ptr_to_ptr:pp', 'compare_var_to_value:hh', 'compare_var_to_var:hh', 'callnative:p',
  'gotonative:p', 'special:h', 'specialvar:hh', 'waitstate:', 'delay:h', 'setflag:h',
  'clearflag:h', 'checkflag:h', 'initclock:', 'dotimebasedevents:', 'gettime:', 'playse:h',
  'waitse:', 'playfanfare:h', 'waitfanfare:', 'playbgm:hb', 'savebgm:h', 'fadedefaultbgm:',
  'fadenewbgm:h', 'fadeoutbgm:b', 'fadeinbgm:b', 'warp:bbbhh', 'warpsilent:bbbhh', 'warpdoor:bbbhh',
  'warphole:bb', 'warpteleport:bbbhh', 'setwarp:bbbhh', 'setdynamicwarp:bbbhh', 'setdivewarp:bbbhh', 'setescapewarp:bbbhh',
  'getplayerxy:hh', 'getpartysize:', 'additem:hh', 'removeitem:hh', 'checkitemspace:hh', 'checkitem:hh',
  'checkitemtype:h', 'addpcitem:hh', 'checkpcitem:hh', 'adddecoration:h', 'removedecoration:h', 'testdecoration:h',
  'checkdecor:h', 'applymovement:hp', 'applymovementat:hpbb', 'waitmovement:h', 'waitmovementat:hbb', 'removeobject:h',
  'removeobjectat:hbb', 'addobject:h', 'addobjectat:hbb', 'setobjectxy:hhh', 'showobjectat:hbb', 'hideobjectat:hbb',
  'faceplayer:', 'turnobject:hb', 'trainerbattle:*', 'trainerbattlebegin:', 'gotopostbattlescript:', 'gotobeatenscript:',
  'checktrainerflag:h', 'settrainerflag:h', 'cleartrainerflag:h', 'setobjectxyperm:hhh', 'copyobjectxytoperm:h', 'setobjectmovementtype:hb',
  'waitmessage:', 'message:q', 'closemessage:', 'lockall:', 'lock:', 'releaseall:',
  'release:', 'waitbuttonpress:', 'yesnobox:bb', 'multichoice:bbbb', 'multichoicedefault:bbbbb', 'multichoicegrid:bbbbb',
  'drawbox:', 'drawboxtext:bbbb', 'op_74:', 'showmonpic:hbb', 'hidemonpic:', 'showcontestpainting:b',
  'braillemessage:p', 'givemon:hbhwwb', 'giveegg:h', 'setmonmove:bbh', 'checkpartymove:h', 'bufferspeciesname:bh',
  'bufferleadmonspeciesname:b', 'bufferpartymonnick:bh', 'bufferitemname:bh', 'bufferdecorationname:bh', 'buffermovename:bh', 'buffernumberstring:bh',
  'bufferstdstring:bh', 'bufferstring:bp', 'mart:p', 'martdecoration:p', 'martdecoration2:p', 'playslotmachine:h',
  'op_8a:', 'choosecontestmon:', 'startcontest:', 'showcontestresults:', 'contestlinktransfer:', 'random:h',
  'addmoney:wb', 'removemoney:wb', 'checkmoney:wb', 'showmoneybox:bbb', 'hidemoneybox:', 'updatemoneybox:bbb',
  'op_96:', 'fadescreen:b', 'fadescreenspeed:bb', 'setflashlevel:h', 'animateflash:b', 'messageautoscroll:q',
  'dofieldeffect:h', 'setfieldeffectargument:bh', 'waitfieldeffect:h', 'setrespawn:h', 'checkplayergender:', 'playmoncry:hh',
  'setmetatile:hhhh', 'resetweather:', 'setweather:h', 'doweather:', 'setstepcallback:b', 'setmaplayoutindex:h',
  'setobjectsubpriority:hhb', 'resetobjectsubpriority:hh', 'createvobject:bbhhbb', 'turnvobject:bb', 'opendoor:hh', 'closedoor:hh',
  'waitdooranim:', 'setdooropen:hh', 'setdoorclosed:hh', 'op_b1:', 'op_b2:', 'checkcoins:bb',
  'addcoins:bb', 'removecoins:bb', 'setwildbattle:hbh', 'dowildbattle:', 'op_b8:bbbb', 'op_b9:',
  'op_ba:', 'op_bb:', 'op_bc:', 'op_bd:bbbb', 'op_be:bbbb', 'op_bf:bbbbb',
  'op_c0:bb', 'op_c1:bb', 'op_c2:bb', 'op_c3:b', 'warpspinenter:bbbhh', 'waitmoncry:',
  'op_c6:bbb', 'op_c7:b', 'op_c8:bbbb', 'op_c9:', 'op_ca:', 'op_cb:',
  'op_cc:bbbbb', 'op_cd:bb', 'op_ce:bb', 'execram:', 'setworldmapflag:h', 'warpteleport2:bbbhh',
  'op_d2:bbb', 'op_d3:q', 'op_d4:bbbbb', 'op_d5:'
]

export const DEFAULT_SKIP: string[] = []

export interface OpInfo {
  name: string
  layout: string // '*' = longueur variable (trainerbattle)
}

// Table des commandes. `skip` retire des noms de la liste de base (la numérotation de la ROM peut en avoir de moins).
export function buildTable(_skip: string[] = DEFAULT_SKIP): OpInfo[] {
  return FRLG.map((n) => {
    const [name, layout] = n.split(':')
    return { name, layout }
  })
}

const TERMINATORS = new Set(['end', 'return', 'goto', 'gotoram', 'killscript', 'gotonative', 'gotostd'])
const JUMPS = new Set(['call', 'goto', 'goto_if', 'call_if'])
// Longueur (octets après l'octet de type) des commandes trainerbattle selon leur type.
const TRAINER_LEN: Record<number, number> = { 0: 12, 1: 16, 2: 16, 3: 8, 4: 16, 5: 12, 6: 20, 7: 16, 8: 20, 9: 12 }

export interface Instr {
  at: number // décalage dans la ROM
  op: string
  args: number[]
}

export interface DecodedScript {
  instrs: Instr[]
  targets: number[] // décalages des scripts appelés ou suivis
  error?: string
}

const SIZE = { b: 1, h: 2, w: 4, p: 4, q: 4 } as const

export function decodeScript(r: Reader, table: OpInfo[], start: number): DecodedScript {
  const instrs: Instr[] = []
  const targets: number[] = []
  let o = start
  for (let n = 0; n < 4000; n++) {
    const code = r.u8(o)
    const info = table[code]
    if (!info) return { instrs, targets, error: `commande inconnue 0x${code.toString(16)} en ${o.toString(16)}` }
    const args: number[] = []
    let p = o + 1
    if (info.layout === '*') {
      const type = r.u8(p)
      const len = TRAINER_LEN[type]
      if (len === undefined) return { instrs, targets, error: `trainerbattle de type ${type} inconnu en ${o.toString(16)}` }
      args.push(type)
      for (let k = 0; k < len; k += 2) args.push(r.u16(p + 1 + k))
      p += 1 + len
    } else {
      for (const c of info.layout) {
        const v = c === 'b' ? r.u8(p) : c === 'h' ? r.u16(p) : r.u32(p)
        if (c === 'p' && !r.isPtr(v)) {
          return { instrs, targets, error: `pointeur invalide (${v.toString(16)}) pour ${info.name} en ${o.toString(16)}` }
        }
        args.push(v)
        p += SIZE[c as keyof typeof SIZE]
      }
    }
    instrs.push({ at: o, op: info.name, args })
    if (JUMPS.has(info.name)) targets.push(r.off(args[args.length - 1]))
    // trainerbattle de type 1 ou 2 : le script qui continue après la victoire (badge, récompense...) est un script à décoder aussi
    if (info.name === 'trainerbattle' && (args[0] === 1 || args[0] === 2)) {
      const cont = ((args[7] ?? 0) | ((args[8] ?? 0) << 16)) >>> 0
      if (r.isPtr(cont)) targets.push(r.off(cont))
    }
    if (TERMINATORS.has(info.name)) break
    o = p
  }
  return { instrs, targets }
}

export interface ScriptGraph {
  scripts: Map<number, Instr[]>
  errors: string[]
}

// Décode un script et tous ceux qu'il appelle ou suit.
export function decodeGraph(r: Reader, table: OpInfo[], roots: number[]): ScriptGraph {
  const scripts = new Map<number, Instr[]>()
  const errors: string[] = []
  const queue = [...roots]
  while (queue.length > 0) {
    const at = queue.pop() as number
    if (scripts.has(at)) continue
    const d = decodeScript(r, table, at)
    scripts.set(at, d.instrs)
    if (d.error) errors.push(`${at.toString(16)}: ${d.error}`)
    for (const t of d.targets) if (!scripts.has(t)) queue.push(t)
  }
  return { scripts, errors }
}

// Table des scripts standards (callstd / gotostd), retrouvée par sa structure : un tableau de pointeurs dont
// l'entrée 2 est le script de PNJ standard (lock, faceplayer, message, waitmessage, waitbuttonpress, release).
// Renvoie les décalages des entrées 0 à 9 (0 et 1 : objet trouvé, 9 : message avec jingle), ou null.
export function findStdTable(r: Reader, table: OpInfo[]): number[] | null {
  const want = ['lock', 'faceplayer', 'message', 'waitmessage', 'waitbuttonpress', 'release']
  for (let o = 0; o < r.rom.length - 32; o += 4) {
    if (!r.isPtr(r.u32(o + 8))) continue
    const d = decodeScript(r, table, r.off(r.u32(o + 8)))
    if (d.error || want.some((w, i) => d.instrs[i]?.op !== w)) continue
    const ents: number[] = []
    for (let i = 0; i < 10; i++) {
      const v = r.u32(o + i * 4)
      if (!r.isPtr(v)) return null
      ents.push(r.off(v))
    }
    return ents
  }
  return null
}
