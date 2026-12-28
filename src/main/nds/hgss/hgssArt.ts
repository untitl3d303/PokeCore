// Images de HeartGold présentées aux lecteurs de Platine : mêmes numéros de fichiers dans chaque archive,
// et noms de Platine pour les archives que `asGen4` ne renomme pas. Correspondance établie en comparant
// le contenu des deux ROM fichier par fichier.
// ATTENTION : les animations d'attaques lisent dans leur code (celui de HeartGold) des numéros de HeartGold
// pour les fonds de `pl_batt_bg` : leur passer la ROM de `asGen4`, jamais celle-ci.
import type { NdsRom } from '../ndsRom'

interface Renumber {
  /** Nombre de fichiers attendu par le lecteur (celui de Platine). */
  count: number
  /** Numéro Platine -> numéro HeartGold ; -1 : pas d'équivalent (fichier vide). */
  at: (i: number) => number
}

const same = (count: number): Renumber => ({ count, at: (i) => i })

// Décors de combat : suite de plages [premier numéro Platine, décalage].
const BG_SHIFTS: [from: number, shift: number][] = [
  [0, 0], [37, -6], [104, -3], [114, -1], [120, 1], [141, 4], [316, 9]
]
const bg = (i: number): number => {
  if (i >= 31 && i <= 36) return -1
  return i + BG_SHIFTS.reduce((shift, [from, s]) => (i >= from ? s : shift), 0)
}

/** Par nom de fichier de l'archive (le dossier change selon le lecteur). */
export const HGSS_RENUMBER: Readonly<Record<string, Renumber>> = {
  'pl_batt_bg.narc': { count: 342, at: bg },
  'pl_batt_obj.narc': same(343),
  // HeartGold ajoute une police au rang 4.
  'pl_font.narc': { count: 8, at: (i) => (i < 4 ? i : i + 1) },
  // Un fichier de plus avant les palettes.
  'pl_winframe.narc': { count: 50, at: (i) => (i < 24 ? i : i + 1) },
  'pl_poke_icon.narc': same(547),
  // Quatre images et quatre palettes ajoutées (une forme de plus).
  'pl_otherpoke.narc': { count: 253, at: (i) => (i < 154 ? i : i < 248 ? i + 4 : i + 8) },
  'weather_sys.narc': { count: 65, at: (i) => (i < 55 ? i : i < 61 ? -1 : i - 6) },
  'pl_plist_gra.narc': same(24),
  'height_o.narc': same(156)
}

/** Noms de Platine des archives absentes de `HGSS_PATHS`. */
export const HGSS_ART_PATHS: Readonly<Record<string, string>> = {
  'poketool/poke_edit/pl_poke_data.narc': 'a/1/8/0',
  'pokeanime/pl_poke_anm.narc': 'a/0/9/0',
  'poketool/pokegra/height.narc': 'a/0/0/5',
  'poketool/pokegra/height_o.narc': 'a/1/1/7',
  'battle/graphic/pl_b_plist_gra.narc': 'a/0/7/1',
  'battle/graphic/b_bag_gra.narc': 'a/0/7/7',
  'battle/graphic/pl_plist_gra.narc': 'a/0/2/1',
  'battle/graphic/pl_pst_gra.narc': 'a/0/3/9',
  'demo/egg/data/egg_data.narc': 'a/1/1/5',
  'demo/egg/data/particle/egg_demo_particle.narc': 'a/1/1/6',
  'demo/shinka/data/particle/shinka_demo_particle.narc': 'a/1/1/9'
}

/** Range les fichiers d'une archive HeartGold aux numéros de Platine. */
export function renumber(files: Buffer[], r: Renumber): Buffer[] {
  return Array.from({ length: r.count }, (_, i) => files[r.at(i)] ?? Buffer.alloc(0))
}

const arts = new WeakSet<NdsRom>()

/** `rom` vient de `asGen4` ; déjà rangée (la ROM du jeu), elle est rendue telle quelle : deux fois décalerait tout. */
export function hgssArt(rom: NdsRom): NdsRom {
  if (arts.has(rom)) return rom
  const files = new Map(rom.files)
  for (const [as, real] of Object.entries(HGSS_ART_PATHS)) {
    const at = rom.files.get(real)
    if (at) files.set(as, at)
  }
  const real = (p: string): string => HGSS_ART_PATHS[p] ?? p
  const done = new Map<string, Buffer[]>()
  const narc = (p: string): Buffer[] => {
    let out = done.get(p)
    if (!out) {
      const r = HGSS_RENUMBER[p.slice(p.lastIndexOf('/') + 1)]
      const raw = rom.narc(real(p))
      done.set(p, (out = r ? renumber(raw, r) : raw))
    }
    return out
  }
  const art: NdsRom = { ...rom, files, narc, file: (p) => rom.file(real(p)) }
  arts.add(art)
  return art
}
