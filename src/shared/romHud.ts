// Description de l'habillage « comme la console » de chaque jeu : places (pixels console) et couleurs des textes posés
// sur les images lues dans la ROM. Un jeu de plus = une description de plus, sans « if » dans les composants.

export type Ink = [string, string] // encre, ombre
// couleur fixe, ou numéro dans la palette de la boîte de texte lue dans la ROM (avec sa valeur de secours)
export type HudColor = string | { pal: number; or: string }
export type HudInk = [HudColor, HudColor]

export interface MenuGrid {
  x: number
  y: number
  dx: number
  dy: number
}

export interface TextboxHud {
  width: number
  height: number
  narrow?: boolean // attaques, « PP » et « TYPE/ » en police étroite ; nom de type trop long aussi
  message: { x: number; y: number; lineH: number; ink: HudInk } // bande de message
  prompt: { x: number; y: number } // « Que doit faire ... ? » (disposition 1)
  actions: MenuGrid // ATTAQUE / SAC / ... : première case et écarts
  moves: MenuGrid & { smallDy: number } // attaques ; smallDy = décalage de la petite police
  ink: HudInk // textes des parties blanches
  disabled: HudInk
  // PP et type de l'attaque visée. ppColors absent : une seule chaîne à la couleur `ink` ; présent : étiquette et nombres
  // séparés, colorés selon ce qui reste [presque la moitié ou moins, quart ou moins, vide, normal]
  pp: { x: number; y: number; numbersX?: number; ppColors?: Ink[] }
  type: { x: number; y: number; smallDy: number; bigName?: boolean; width: number } // bigName : nom du type en police normale
}

export interface HealthGeo {
  nameX: number
  textY: number // nom et niveau
  levelX: number // début du niveau quand il a 3 chiffres
  labelX: number // étiquette « PV »
  barX: number
  barY: number
  status: { x: number; y: number; hidesLabel: boolean }
  caughtX: number
  // PV chiffrés : courant calé à droite sur curEnd ; maximum commencé à maxX ou calé à droite sur maxEnd
  hp?: { y: number; curEnd: number; slashX?: number; maxX?: number; maxEnd?: number }
  exp?: { x: number; y: number }
}

export interface HealthHud {
  ink: string
  shade: string
  male: string
  female: string
  erase?: { x: number; y: number; w: number; h: number; color: string } // inscription du cadre à effacer
  player: HealthGeo
  foe: HealthGeo
  playerDouble?: HealthGeo // cadre du joueur propre au combat double (image à part, sans PV chiffrés ni expérience)
}

export interface DialogHud {
  width: number
  height: number
  x: number
  y: number
  lineH: number
  wrap: number // largeur d'une ligne
  ink: Ink
  // 'corner' : flèche fixe en bas à droite ; 'text' : à la suite de la dernière lettre, comme la console
  // bob : image de la ROM glissant de ces décalages (pixels), chacun tenu `frames` images à 60 par seconde
  arrow: { color: string; at: 'corner' | 'text'; bob?: { y: number[]; frames: number } }
}

export interface ChoiceHud {
  textY: number
  ink: Ink // sur la carte
  battleInk: Ink // en combat
}

export interface RomHud {
  textbox: TextboxHud
  health: HealthHud
  dialog: DialogHud
  choice: ChoiceHud
}

const FIELD_INK: Ink = ['#636363', '#d6d6ce']
const LIGHT: HudInk = [{ pal: 1, or: '#f8f8f8' }, { pal: 6, or: '#685870' }]
const DARK: HudInk = [{ pal: 24, or: '#585050' }, { pal: 23, or: '#d8d0d8' }]

const KANTO_BOX: HealthGeo = {
  nameX: 12,
  textY: 4,
  levelX: 64,
  labelX: 32,
  barX: 48,
  barY: 16,
  status: { x: 24, y: 16, hidesLabel: true },
  caughtX: 16
}

export const HUD_KANTO: RomHud = {
  textbox: {
    width: 240,
    height: 48,
    message: { x: 16, y: 8, lineH: 16, ink: LIGHT },
    prompt: { x: 16, y: 8 },
    actions: { x: 136, y: 8, dx: 60, dy: 16 },
    moves: { x: 16, y: 8, dx: 72, dy: 16, smallDy: 1 },
    ink: DARK,
    disabled: [{ pal: 23, or: '#b0b0b0' }, { pal: 25, or: '#e0e0e0' }],
    pp: { x: 168, y: 8 },
    type: { x: 168, y: 24, smallDy: 1, width: 64 }
  },
  health: {
    ink: '#424242',
    shade: '#ded6b5',
    male: '#4a9cf7',
    female: '#f77373',
    erase: { x: 63, y: 9, w: 30, h: 7, color: '#ffffde' }, // « Lv » anglais dessiné dans le cadre
    player: { ...KANTO_BOX, hp: { y: 20, curEnd: 64, maxX: 73 }, exp: { x: 32, y: 32 } },
    foe: KANTO_BOX
  },
  dialog: { width: 240, height: 48, x: 16, y: 8, lineH: 16, wrap: 200, ink: FIELD_INK, arrow: { color: '#e60808', at: 'corner' } },
  choice: { textY: 0, ink: FIELD_INK, battleInk: FIELD_INK }
}

const EM_DARK: Ink = ['#4a4a4a', '#d5d5cd'] // fenêtres blanches du combat

export const HUD_EMERALD: RomHud = {
  textbox: {
    width: 240,
    height: 48,
    narrow: true,
    message: { x: 16, y: 9, lineH: 16, ink: LIGHT },
    prompt: { x: 9, y: 9 },
    actions: { x: 136, y: 9, dx: 56, dy: 16 },
    moves: { x: 16, y: 9, dx: 72, dy: 16, smallDy: 1 },
    ink: EM_DARK,
    disabled: [{ pal: 23, or: '#b0b0b0' }, { pal: 25, or: '#e0e0e0' }],
    pp: {
      x: 168,
      y: 9,
      numbersX: 202,
      ppColors: [
        ['#d5c500', '#fff68b'],
        ['#ff8300', '#ffee73'],
        ['#e61800', '#f6de9c'],
        ['#4a4a4a', '#dedede']
      ]
    },
    type: { x: 168, y: 25, smallDy: 1, bigName: true, width: 64 }
  },
  health: {
    ink: '#424242',
    shade: '#ded6b5',
    male: '#41cdff',
    female: '#ff9c94',
    player: {
      nameX: 16,
      textY: 3,
      levelX: 72,
      labelX: 32,
      barX: 48,
      barY: 16,
      status: { x: 16, y: 24, hidesLabel: false }, // sous le nom, l'étiquette « PV » reste
      caughtX: 16,
      hp: { y: 21, curEnd: 75, slashX: 75, maxEnd: 95 },
      exp: { x: 32, y: 32 }
    },
    foe: { nameX: 8, textY: 3, levelX: 64, labelX: 24, barX: 40, barY: 16, status: { x: 8, y: 16, hidesLabel: true }, caughtX: 8 },
    playerDouble: { nameX: 16, textY: 3, levelX: 72, labelX: 32, barX: 48, barY: 16, status: { x: 16, y: 16, hidesLabel: true }, caughtX: 16 }
  },
  dialog: { width: 240, height: 48, x: 16, y: 9, lineH: 16, wrap: 216, ink: FIELD_INK, arrow: { color: '#e60808', at: 'text', bob: { y: [0, -1, -2, -1], frames: 9 } } },
  choice: { textY: 1, ink: FIELD_INK, battleInk: EM_DARK }
}

// `game` = jeu de la ROM d'où viennent les images (RomInfo.game).
export function romHud(game: string | undefined): RomHud {
  return game === 'emerald' ? HUD_EMERALD : HUD_KANTO
}

export function hudColor(c: HudColor, palette: string[] | null | undefined): string {
  return typeof c === 'string' ? c : (palette?.[c.pal] ?? c.or)
}

export function hudInk(ink: HudInk, palette: string[] | null | undefined): Ink {
  return [hudColor(ink[0], palette), hudColor(ink[1], palette)]
}

// Couleur des PP d'après ce qui reste : 3 = normal, 0 = la moitié ou moins, 1 = le quart ou moins, 2 = plus rien.
export function ppState(pp: number, max: number): 0 | 1 | 2 | 3 {
  if (pp === max) return 3
  if (max <= 7) return pp > (max <= 2 ? 1 : 2) ? 3 : (Math.max(0, 2 - pp) as 0 | 1 | 2)
  if (pp === 0) return 2
  if (pp <= Math.floor(max / 4)) return 1
  return pp > Math.floor(max / 2) ? 3 : 0
}
