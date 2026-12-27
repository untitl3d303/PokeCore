// HeartGold : même moteur que Platine, mais archives sans nom (a/x/y/z) et code principal compressé.
// `asGen4` présente la ROM sous les chemins de Platine : les lecteurs de nds/gen4 s'en servent tels quels.
// Correspondance établie en comparant le contenu des archives des deux ROM (docs/plan-heartgold.md).
import { openNds, type NdsRom } from '../ndsRom'
import { unpackBackwards } from '../ndsOverlay'
import { toPlatinumLand } from './hgssLand'
import { hgssWildPath } from './hgssWild'
import { PLAIN_AREAS, placeAreas, SAFARI_MATRIX, splitSafariPath } from './johtoSafariLayout'

export const HGSS_PATHS: Readonly<Record<string, string>> = {
  // Cartes
  'fielddata/areadata/area_data.narc': 'a/0/4/2',
  'fielddata/areadata/area_build_model/area_build.narc': 'a/0/4/3',
  'fielddata/areadata/area_map_tex/map_tex_set.narc': 'a/0/4/4',
  'fielddata/areadata/area_build_model/areabm_texset.narc': 'a/0/7/0',
  'fielddata/mapmatrix/map_matrix.narc': 'a/0/4/1',
  'fielddata/land_data/land_data.narc': 'a/0/6/5',
  'fielddata/build_model/build_model.narc': 'a/0/4/0', // dehors ; dedans : HGSS_ROOM_MODELS
  'fielddata/eventdata/zone_event.narc': 'a/0/3/2',
  'fielddata/script/scr_seq.narc': 'a/0/1/2',
  'fielddata/encountdata/pl_enc_data.narc': 'a/0/3/7', // format différent de Platine
  'arc/bm_anime.narc': 'a/1/0/6',
  'arc/bm_anime_list.narc': 'a/1/0/7', // dehors ; dedans : HGSS_ROOM_ANIMS
  'data/mmodel/mmodel.narc': 'a/0/8/1',
  'data/mmodel/fldeff.narc': 'a/1/0/3',
  // Textes et données
  'msgdata/pl_msg.narc': 'a/0/2/7',
  'application/custom_ball/data/cb_data.narc': 'a/0/8/7',
  'application/custom_ball/edit/pl_cb_data.narc': 'a/1/8/5', // capsules des dresseurs
  'poketool/personal/pl_personal.narc': 'a/0/0/2',
  'poketool/personal/pl_growtbl.narc': 'a/0/0/3',
  'poketool/personal/wotbl.narc': 'a/0/3/3',
  'poketool/personal/evo.narc': 'a/0/3/4',
  'poketool/waza/pl_waza_tbl.narc': 'a/0/1/1',
  'poketool/trainer/trdata.narc': 'a/0/5/5',
  'poketool/trainer/trpoke.narc': 'a/0/5/6',
  'poketool/trmsg/trtbl.narc': 'a/0/5/7',
  'itemtool/itemdata/pl_item_data.narc': 'a/0/1/7',
  'itemtool/itemdata/item_icon.narc': 'a/0/1/8',
  // Images et combat
  'poketool/pokegra/pl_pokegra.narc': 'a/0/0/4',
  'poketool/pokegra/pl_otherpoke.narc': 'a/1/1/4',
  'poketool/icongra/pl_poke_icon.narc': 'a/0/2/0',
  'poketool/trgra/trfgra.narc': 'a/0/5/8',
  'poketool/trgra/trbgra.narc': 'a/0/0/6',
  'battle/graphic/pl_batt_bg.narc': 'a/0/0/7',
  'battle/graphic/pl_batt_obj.narc': 'a/0/0/8',
  'graphic/pl_font.narc': 'a/0/1/6',
  'graphic/pl_winframe.narc': 'a/0/3/8',
  // Animations et sons
  'wazaeffect/we.arc': 'a/0/1/0',
  'wazaeffect/we_sub.narc': 'a/0/6/1',
  'wazaeffect/effectclact/wechar.narc': 'a/0/2/2',
  'wazaeffect/effectclact/wepltt.narc': 'a/0/2/3',
  'wazaeffect/effectclact/wecell.narc': 'a/0/2/4',
  'wazaeffect/effectclact/wecellanm.narc': 'a/0/2/5',
  'wazaeffect/effectdata/waza_particle.narc': 'a/0/2/9',
  'wazaeffect/effectdata/ball_particle.narc': 'a/0/9/5',
  'data/sound/pl_sound_data.sdat': 'data/sound/gs_sound_data.sdat'
}
export const HGSS_ROOM_MODELS = 'a/1/4/8'
export const HGSS_ROOM_ANIMS = 'a/1/0/8'
export const isHgss = (rom: NdsRom): boolean => /^IP[KG]/.test(rom.code)

/** ROM DS de région ouverte sous les chemins de Platine, que ce soit Platine ou HeartGold. */
export function openGen4(path: string): NdsRom {
  const safari = splitSafariPath(path) // Parc Safari : la disposition des zones peut suivre le chemin
  const rom = openNds(safari.path)
  try {
    return isHgss(rom) ? asGen4(rom, safari.areas) : rom
  } catch (e) {
    rom.close()
    throw e
  }
}

/** Code principal décompressé (la longueur de l'en-tête est celle du code compressé). */
export function readMainCode(rom: NdsRom): Buffer {
  const h = rom.read(0x20, 0x10)
  return unpackBackwards(rom.read(h.readUInt32LE(0), h.readUInt32LE(12)))
}

// Le code décompressé est présenté à une position fictive, au-delà de la fin de la ROM.
const CODE_AT = 0x20000000

const LAND = 'fielddata/land_data/land_data.narc'
const ENCOUNTERS = 'fielddata/encountdata/pl_enc_data.narc'

export function asGen4(rom: NdsRom, safari: readonly number[] = PLAIN_AREAS): NdsRom {
  const files = new Map(rom.files)
  // rencontres : la cartouche porte les tables des deux versions, chacune lit la sienne
  const paths: Record<string, string> = { ...HGSS_PATHS, [ENCOUNTERS]: hgssWildPath(rom) }
  for (const [as, real] of Object.entries(paths)) {
    const at = rom.files.get(real)
    if (at) files.set(as, at)
  }
  const code = readMainCode(rom)
  const real = (p: string): string => paths[p] ?? p
  const read = (start: number, length: number): Buffer => {
    if (start >= CODE_AT) return Buffer.from(code.subarray(start - CODE_AT, start - CODE_AT + length))
    const b = rom.read(start, length)
    const put = (at: number, v: number): void => {
      if (at >= start && at + 4 <= start + b.length) b.writeUInt32LE(v, at - start)
    }
    put(0x20, CODE_AT) // en-tête : position puis longueur du code principal
    put(0x2c, code.length)
    return b
  }
  let lands: Buffer[] | undefined // terrains remis au format de Platine
  let matrices: Buffer[] | undefined // Parc Safari : les six zones posées dans sa matrice (vide dans la ROM)
  const narc = (p: string): Buffer[] =>
    p === LAND ? (lands ??= rom.narc(real(p)).map(toPlatinumLand))
    : p === 'fielddata/mapmatrix/map_matrix.narc' ? (matrices ??= rom.narc(real(p)).map((b, i) => (i === SAFARI_MATRIX ? placeAreas(b, safari) : b)))
    : rom.narc(real(p))
  return { ...rom, files, read, file: (p) => rom.file(real(p)), narc }
}
