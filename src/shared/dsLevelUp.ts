// Montée de niveau en combat (écran DS) : fenêtre des six stats (gains puis totaux) et, pour un équipier qui n'est
// pas au combat, son étiquette en haut à droite. Places relevées sur l'écran du haut de la console.
import { menuBox } from './dsBoxes'
import { blit, canvas, textW, write, type Img } from './dsImg'
import type { DsUi } from './dsUi'
import type { LevelStats } from './levelStats'

// Rang de chaque ligne dans les noms de stats de la ROM : PV max, Attaque, Défense, Atq. Spé., Déf. Spé., Vitesse.
const NAMES = [8, 1, 2, 4, 5, 3]
// places de la console : la fenêtre passe par-dessus le haut de la boîte de texte
const WIN = { x: 128, y: 48, w: 128, h: 112 }
const INK = { x: 8, y: 8, right: 116, line: 16 }
const BENCH = { x: 176, y: 8 }

export function levelUpImage(ui: DsUi<Img>, s: LevelStats, totals: boolean, icon?: Img | null): Img {
  const sheet = ui.menus!.sheet!
  const out = canvas(256, 192)
  const font = ui.fonts.system
  if (s.bench) {
    const b = s.bench
    blit(out, sheet.star, sheet.starAt[0], sheet.starAt[1])
    if (icon) blit(out, icon, 152 - (icon.width >> 1), 24 - (icon.height >> 1))
    write(out, font, b.name, BENCH.x, BENCH.y, sheet.starText)
    if (b.gender) write(out, font, b.gender === 'M' ? '♂' : '♀', BENCH.x + textW(font, b.name), BENCH.y, b.gender === 'M' ? ui.party.male : ui.party.female)
    write(out, font, `${sheet.words[23]}${b.level}`, BENCH.x, BENCH.y + INK.line, sheet.starText)
  }
  blit(out, menuBox(ui, WIN.w, WIN.h), WIN.x, WIN.y)
  NAMES.forEach((name, i) => {
    const y = WIN.y + INK.y + i * INK.line
    write(out, font, sheet.statNames[name] ?? '', WIN.x + INK.x, y, sheet.value)
    // ordre des listes : PV, Attaque, Défense, Atq. Spé., Déf. Spé., Vitesse
    const v = totals ? String(s.after[i]) : `+${s.after[i] - s.before[i]}`
    write(out, font, v, WIN.x + INK.right - textW(font, v), y, sheet.value)
  })
  return out
}
