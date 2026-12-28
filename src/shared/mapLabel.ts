// Noms lisibles des cartes (« Labo du Prof. Chen », « Centre de soins de Jadielle »...), déduits du nom de section
// de la carte (lu dans la ROM de l'utilisateur) et de ce que contient la carte. Logique pure : les noms ne sont
// calculés qu'à partir du cache utilisateur, jamais stockés dans le dépôt.
import { tr } from './lang/tr'

export interface LabelMap {
  group: number
  index: number
  mapsec: number
  width: number
  height: number
  outdoor: boolean // extérieur, d'après le type de carte de la ROM (isOutdoorType)
  type?: number // type de carte de la ROM (voir isOutdoorType)
  warps: { group: number; index: number; x: number; y: number }[]
  leads?: { group: number; index: number }[] // cartes où ses scripts emmènent (bateau, salles de concours)
  badge?: boolean // un script y donne un badge
  hasMart: boolean // contient un script de boutique
  texts: string[] // textes des PNJ et panneaux
}

// Type de carte de l'en-tête (+0x17), le même en Rouge Feu et Émeraude : 1 village, 2 ville, 3 route, 4 grotte,
// 5 fond marin, 6 chenal, 8 intérieur, 9 base secrète.
export const isOutdoorType = (type: number): boolean => type === 1 || type === 2 || type === 3 || type === 5 || type === 6

export interface HealSpot {
  group: number
  map: number
  x: number
  y: number
}

const key = (g: number, i: number): string => `${g}-${i}`
const de = (name: string): string => (/^[AEIOUÉÈÂ]/i.test(name) ? `d'${name}` : `de ${name}`) // français ; en anglais on écrit « <nom> monstre Center »

export function buildMapLabels(maps: LabelMap[], sections: Record<string, string>, heal: HealSpot[]): Record<string, string> {
  const byKey = new Map(maps.map((m) => [key(m.group, m.index), m]))
  const at = (w: { group: number; index: number }): LabelMap | undefined => byKey.get(key(w.group, w.index))
  // Section sans nom (bateau, salles de concours) : la console la situe là d'où l'on vient, donc le lieu qui y mène.
  const from = new Map<string, string>()
  const named = (m: LabelMap): string | undefined => sections[String(m.mapsec)] ?? from.get(key(m.group, m.index))
  for (let more = true; more; ) {
    more = false
    for (const m of maps) {
      const name = named(m)
      if (!name) continue
      for (const w of [...m.warps, ...(m.leads ?? [])]) {
        const to = at(w)
        if (!to || named(to)) continue
        from.set(key(to.group, to.index), name)
        more = true
      }
    }
  }
  const base = (m: LabelMap): string => named(m) ?? tr(`Lieu ${m.mapsec}`, `Place ${m.mapsec}`)
  // Pièces reliées par des portes sans repasser dehors, dans la même section (étages d'un Centre, sous-sol d'une arène)
  const inside = (m: LabelMap): LabelMap[] => [...new Set(m.warps.map(at))].filter((o): o is LabelMap => !!o && o !== m && !o.outdoor && o.mapsec === m.mapsec)
  const kind = new Map<string, string>() // clé de carte -> libellé complet

  // Centres de soins : la porte posée juste au-dessus de la case de soin de l'extérieur mène au Centre.
  const homes = new Set<LabelMap>()
  const halls = new Set<LabelMap>() // hall de la Ligue de Hoenn : on y soigne et on y vend, sans être un Centre ni une boutique
  for (const h of heal) {
    const out = byKey.get(key(h.group, h.map))
    if (!out?.outdoor) continue
    const door = out.warps.find((w) => w.x === h.x && w.y >= h.y - 2 && w.y <= h.y - 1 && !at(w)?.outdoor)
    const centre = door && at(door)
    if (!centre) continue
    const rooms = inside(centre)
    if (centre.texts.some((t) => /CENTRE\s+POK|POK.MON\s+CENTER/i.test(t) && /bienvenue|welcome/i.test(t))) {
      if (rooms.length > 1) {
        halls.add(centre)
        continue
      }
      const label = tr(`Centre {#Mon} ${de(base(out))}`, `${base(out)} {#Mon} Center`)
      kind.set(key(centre.group, centre.index), label)
      for (const o of rooms) kind.set(key(o.group, o.index), tr(`${label} (étage)`, `${label} (upstairs)`))
    } else homes.add(centre)
  }
  // Hoenn : deux maisons possibles selon le personnage de chacun, on ne dit donc pas laquelle est celle du joueur.
  if (homes.size === 1)
    for (const m of homes) {
      const label = tr('Maison du joueur', "Player's house")
      kind.set(key(m.group, m.index), label)
      for (const o of inside(m)) kind.set(key(o.group, o.index), tr(`${label} (étage)`, `${label} (upstairs)`))
    }
  // Labo du Prof. : l'intérieur où son nom revient le plus souvent dans les textes (au moins 3 fois)
  for (const [re, label] of [
    [/PROF\. (CHEN|OAK)\b/i, tr('Labo du Prof. Chen', "Prof. Oak's Lab")],
    [/PROF\. (SEKO|BIRCH)\b/i, tr('Labo du Prof. Seko', "Prof. Birch's Lab")]
  ] as const) {
    const count = (m: LabelMap): number => m.texts.filter((t) => re.test(t)).length
    const lab = maps.filter((m) => !m.outdoor && !homes.has(m) && count(m) >= 3).sort((a, b) => count(b) - count(a))[0]
    if (lab) kind.set(key(lab.group, lab.index), label)
  }
  // Arènes : l'intérieur où l'on reçoit un badge, et ses autres étages
  for (const m of maps) {
    if (m.outdoor || !m.badge) continue
    for (const o of [m, ...inside(m)]) kind.set(key(o.group, o.index), tr(`Arène ${de(base(m))}`, `${base(m)} Gym`))
  }

  // Les autres : le nom de la section, seul comme sur la console ; « intérieur » si le même lieu a aussi un extérieur.
  // Grottes et fonds marins : toujours le nom seul (le sommet du Mont Braise est une « grotte » pour la ROM).
  const outside = new Set(maps.filter((m) => m.outdoor && m.type !== 5).map(base))
  const gyms = new Set(maps.filter((m) => m.badge && !m.outdoor).flatMap((m) => [m, ...inside(m)]))
  const single = new Set<string>() // jamais numérotés
  const raw = new Map<string, string>()
  for (const m of maps) {
    const k = key(m.group, m.index)
    const fixed = kind.get(k)
    const name = base(m)
    const inner = !fixed && !m.outdoor && m.type !== 4 && outside.has(name)
    const mart = inner && m.hasMart && !halls.has(m)
    const v = fixed ?? (mart ? tr(`Boutique ${de(name)}`, `${name} Mart`) : inner ? tr(`${name} (intérieur)`, `${name} (inside)`) : name)
    raw.set(k, v)
    if (gyms.has(m) || (!fixed && !mart && (outside.has(name) || m.type === 5))) single.add(v)
  }
  const counts = new Map<string, number>()
  for (const v of raw.values()) counts.set(v, (counts.get(v) ?? 0) + 1)
  const seen = new Map<string, number>()
  const out: Record<string, string> = {}
  for (const m of maps) {
    const k = key(m.group, m.index)
    const v = raw.get(k) as string
    const n = (seen.get(v) ?? 0) + 1
    seen.set(v, n)
    out[k] = (counts.get(v) as number) > 1 && !single.has(v) ? `${v} (${n})` : v
  }
  return out
}
