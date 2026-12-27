// Qui peut accompagner le joueur : relevé dans les scripts des zones (appels au script commun qui prend un partenaire).
import type { UnysPartner } from '../../../shared/unysPartner'
import { UNYS_PARTNER } from '../../../shared/unysFlags'
import { unysLook } from '../../../shared/unysLooks'
import type { SpriteSheet } from '../../../shared/maps'
import type { ScriptIR } from '../../../shared/scriptIr'
import type { NdsRom } from '../ndsRom'
import { readGen5Events } from './gen5Events'
import { GEN5_SCRIPTS, readGen5Scripts } from './gen5Scripts'
import { unysZones } from './unysMap'
import { unysActorSheet } from './unysPeople'
import { unysScripts } from './unysScripts'

const TAKE = 10535
const CALL = Buffer.from([28, 0, TAKE & 255, TAKE >> 8])
const SETS = [40, 42]
const ACTOR = 0x8000
const SCRIPT = 0x8004
const NEAR = 6 // les réglages précèdent l'appel de quelques commandes
const STILL = 8

export interface PairCall {
  zone: number
  actor: number
  script: number
}

const known = new WeakMap<NdsRom, PairCall[]>()

export function unysPairCalls(rom: NdsRom): PairCall[] {
  let got = known.get(rom)
  if (got) return got
  got = []
  const files = rom.narc(GEN5_SCRIPTS)
  for (const zone of unysZones(rom)) {
    if (!files[zone.scripts]?.includes(CALL)) continue
    const list = [...(readGen5Scripts(rom).file(zone.scripts)?.commands.values() ?? [])].sort((a, b) => a.at - b.at)
    list.forEach((c, i) => {
      if (c.id !== 28 || c.args[0] !== TAKE) return
      const near = list.slice(Math.max(0, i - NEAR), i).filter((s) => SETS.includes(s.id))
      const of = (v: number): number | undefined => near.filter((s) => s.args[0] === v).at(-1)?.args[1]
      const [actor, script] = [of(ACTOR), of(SCRIPT)]
      if (actor === undefined || script === undefined || got!.some((p) => p.zone === zone.id && p.actor === actor && p.script === script)) return
      got!.push({ zone: zone.id, actor, script })
    })
  }
  known.set(rom, got)
  return got
}

/** Les partenaires possibles sur la carte d'une zone : leur image, et leurs scripts traduits pour cette zone. */
export function unysPartners(rom: NdsRom, zone: number): { partners: UnysPartner[]; sprites: Record<number, SpriteSheet>; scripts: ScriptIR['scripts']; texts: ScriptIR['texts'] } {
  const out = { partners: [] as UnysPartner[], sprites: {} as Record<number, SpriteSheet>, scripts: {}, texts: {} }
  for (const p of unysPairCalls(rom)) {
    const npc = readGen5Events(rom, unysZones(rom)[p.zone]).npcs.find((n) => n.id === p.actor)
    const sheet = npc && unysActorSheet(rom, npc.model)
    if (!npc || !sheet) continue
    const own = unysScripts(rom, p.zone, [p.script], zone)
    const script = own.entry(p.script)
    const follow = own.follow(script) // avant la copie : il s'ajoute aux scripts
    Object.assign(out.scripts, own.ir.scripts)
    Object.assign(out.texts, own.ir.texts)
    out.sprites[unysLook(npc.model)] = sheet
    out.partners.push({
      ...p,
      follow,
      object: { localId: UNYS_PARTNER, graphicsId: unysLook(npc.model), x: 0, y: 0, trainer: false, sight: 0, script, movement: STILL, range: 0, flag: 0 }
    })
  }
  return out
}
