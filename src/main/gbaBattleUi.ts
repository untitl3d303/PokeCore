import { decompressLz77 } from '@shared/lz77'
import { lzSize } from './gbaBattle'
import type { Reader } from './gbaMaps'
import { encodePngRgba } from './pngRgba'

// Étiquettes (tags) des images de l'interface de combat de FireRed/LeafGreen.
const TAG_BOX_PLAYER = 0xd6ff // cadre de PV du joueur (combat simple) : 128 tuiles
const TAG_BOX_FOE = 0xd700 // cadre « adverse » gardé pour Rouge Feu (en fait celui du 2e monstre du joueur en double)
// Vrai cadre adverse : 64 tuiles (en combat simple la table des feuilles en annonce 128).
const TAG_BOX_OPPONENT = 0xd701
const TAG_PAL_BOX = 0xd6ff // palette des cadres
const TAG_PAL_BAR = 0xd704 // palette de la barre de PV (les éléments suivent juste après)
// Résumé d'équipe des combats de dresseurs (barre + 6 balles) : barre 16 tuiles compressées (étiquette 0xD70C,
// palette des cadres) et 4 balles de 8x8 non compressées (étiquette 0xD714, palette de la barre de PV).
// Vérifié sur la ROM FR : barre 0xE7BB04, balles 0xD12404 (normale, vide, statut, K.O.).
const TAG_TRAY = 0xd70c
const TAG_TRAY_BALLS = 0xd714
export const TRAY_W = 128 // la barre : 4 morceaux de 32x8 côte à côte (tuiles 0 à 15)

export interface BattleUiFile {
  name: string
  data: Buffer
}

// Position des tuiles dans la table des éléments (vérifiée sur la ROM) :
// 1-2 = étiquette « PV » ; 3 à 11 = barre verte remplie de 0 à 8 pixels ;
// 47 à 55 = barre jaune ; 56 à 64 = barre rouge.
const LABEL_TILES = [1, 2]
const BAR_STATES: Record<string, number> = { green: 3, yellow: 47, red: 56 }
// Petite Ball « espèce déjà capturée » (cadre ennemi, combats sauvages) : élément 70. Vérifié sur la ROM FR
// dans le code du jeu (0x80498FC : « mov r0, #70 » puis la fonction qui renvoie table + n * 32) ; le jeu la copie
// dans la tuile 8 de la barre de PV ennemie, dessinée 32 pixels à gauche de la barre (sous-sprites 0x25A7E8).
const CAUGHT_TILE = 70
const ELEMENT_TILES = CAUGHT_TILE + 1

// unpacked : taille décompressée, quand la table annonce plus grand que les données.
function findSheet(r: Reader, tag: number, size: number, unpacked = size): number {
  for (let p = 0; p + 8 <= r.rom.length; p += 4) {
    if (r.u16(p + 6) !== tag || r.u16(p + 4) !== size) continue
    if (lzSize(r, r.u32(p)) === unpacked) return r.off(r.u32(p))
  }
  return -1
}

function findRawSheet(r: Reader, tag: number, size: number): number {
  for (let p = 0; p + 8 <= r.rom.length; p += 4) {
    const v = r.u32(p)
    if (r.u16(p + 6) === tag && r.u16(p + 4) === size && r.isPtr(v) && r.u8(r.off(v)) !== 0x10) return r.off(v)
  }
  return -1
}

// Bande de tuiles 4 bits (n tuiles côte à côte, 8 px de haut).
function renderStrip(tiles: Uint8Array, n: number, pal: number[]): Buffer {
  const rgba = Buffer.alloc(n * 8 * 8 * 4)
  for (let t = 0; t < n; t++) putTile(rgba, n * 8, tiles, t, pal, t * 8, 0)
  return rgba
}

function findPalette(r: Reader, tag: number): number {
  for (let p = 0; p + 8 <= r.rom.length; p += 4) {
    const v = r.u32(p)
    if (!r.isPtr(v) || r.u16(p + 4) !== tag || r.u16(p + 6) !== 0) continue
    const o = r.off(v)
    if (r.u16(o) === 0 && r.u8(o + 2) !== 0x10) return o // palette brute : la couleur 0 est vide
  }
  return -1
}

function readPalette(r: Reader, o: number): number[] {
  const pal: number[] = []
  for (let i = 0; i < 16; i++) pal.push(r.u16(o + i * 2) & 0x7fff)
  return pal
}

// Dessine une tuile 4 bits (8x8) dans une image RGBA.
function putTile(
  rgba: Buffer,
  width: number,
  tiles: Uint8Array,
  index: number,
  pal: number[],
  dx: number,
  dy: number
): void {
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const byte = tiles[index * 32 + y * 4 + (x >> 1)] ?? 0
      const ci = x & 1 ? byte >> 4 : byte & 15
      if (ci === 0) continue
      const c = pal[ci] ?? 0
      const i = ((dy + y) * width + dx + x) * 4
      rgba[i] = Math.round(((c & 31) * 255) / 31)
      rgba[i + 1] = Math.round((((c >> 5) & 31) * 255) / 31)
      rgba[i + 2] = Math.round((((c >> 10) & 31) * 255) / 31)
      rgba[i + 3] = 255
    }
  }
}

// Un cadre = deux sprites côte à côte ; chacun est une grille de tuiles (8 tuiles de large).
function renderBox(tiles: Uint8Array, rowsPerSprite: number, pal: number[]): Buffer {
  const w = 128
  const h = rowsPerSprite * 8
  const rgba = Buffer.alloc(w * h * 4)
  const perSprite = 8 * rowsPerSprite
  for (let s = 0; s < 2; s++) {
    for (let t = 0; t < perSprite; t++) {
      putTile(rgba, w, tiles, s * perSprite + t, pal, s * 64 + (t % 8) * 8, Math.floor(t / 8) * 8)
    }
  }
  return rgba
}

// Icônes de statut : tuiles 21 à 35 de la table des éléments, 3 tuiles (24x8) par icône, dans l'ordre
// poison, paralysie, sommeil, gel, brûlure. La table les dessine avec des couleurs de remplacement
// (indices 12 et 3) : on les peint ici avec les couleurs habituelles de chaque statut.
const STATUS_FIRST_TILE = 21
const STATUS_COLORS: [number, number][] = [
  [0x4c15, 0x2c0e], // poison : violet
  [0x0fbe, 0x06f6], // paralysie : jaune
  [0x5ef7, 0x4210], // sommeil : gris
  [0x7f13, 0x6a8a], // gel : bleu clair
  [0x1d7f, 0x10b9] // brûlure : rouge
]
export const UI_STATUS_W = 24 * STATUS_COLORS.length

function renderStatus(elements: Uint8Array, barPal: number[], colors: [number, number][]): Buffer {
  const rgba = Buffer.alloc(UI_STATUS_W * 8 * 4)
  colors.forEach(([body, edge], k) => {
    const pal = [...barPal]
    pal[12] = body
    pal[3] = edge
    for (let t = 0; t < 3; t++) putTile(rgba, UI_STATUS_W, elements, STATUS_FIRST_TILE + k * 3 + t, pal, k * 24 + t * 8, 0)
  })
  return rgba
}

export const UI_ELEMENTS_W = 72
export const UI_ELEMENTS_H = 40

// Image des éléments (72x40) : ligne 0 = étiquette « PV », lignes 1 à 3 = barre verte, jaune, rouge
// (9 états : 0 à 8 pixels remplis), ligne 4 = barre d'expérience (bleue).
function renderElements(elements: Uint8Array, barPal: number[], boxPal: number[]): Buffer {
  const rgba = Buffer.alloc(UI_ELEMENTS_W * UI_ELEMENTS_H * 4)
  LABEL_TILES.forEach((t, i) => putTile(rgba, UI_ELEMENTS_W, elements, t, barPal, i * 8, 0))
  let row = 1
  for (const first of Object.values(BAR_STATES)) {
    for (let k = 0; k < 9; k++) putTile(rgba, UI_ELEMENTS_W, elements, first + k, barPal, k * 8, row * 8)
    row++
  }
  // Barre d'expérience : mêmes tuiles que la jaune, avec les couleurs bleues de la palette des cadres.
  const expPal = [...boxPal]
  expPal[12] = boxPal[15] // corps de la barre
  expPal[13] = boxPal[11] // reflet du dessus
  for (let k = 0; k < 9; k++) putTile(rgba, UI_ELEMENTS_W, elements, BAR_STATES.yellow + k, expPal, k * 8, 4 * 8)
  return rgba
}

// Émeraude : le jeu ne change que la couleur du corps (12) ; le reste vient de la palette de la barre.
const rgb15 = (r: number, g: number, b: number): number => r | (g << 5) | (b << 10)
const EMERALD_STATUS = [rgb15(24, 12, 24), rgb15(23, 23, 3), rgb15(20, 20, 17), rgb15(17, 22, 28), rgb15(28, 14, 10)]

// emerald : cadre adverse exact, cadres propres au combat double (mêmes étiquettes, feuilles de 64 tuiles) et couleurs
// de statut propres au jeu.
export function extractBattleUi(r: Reader, emerald = false): BattleUiFile[] | null {
  const player = findSheet(r, TAG_BOX_PLAYER, 0x1000)
  const foe = emerald ? findSheet(r, TAG_BOX_OPPONENT, 0x1000, 0x800) : findSheet(r, TAG_BOX_FOE, 0x800)
  const boxPalOff = findPalette(r, TAG_PAL_BOX)
  const barPalOff = findPalette(r, TAG_PAL_BAR)
  if (player < 0 || foe < 0 || boxPalOff < 0 || barPalOff < 0) return null
  const boxPal = readPalette(r, boxPalOff)
  const barPal = readPalette(r, barPalOff)
  const elements = r.rom.subarray(barPalOff + 0x20, barPalOff + 0x20 + ELEMENT_TILES * 32)
  const tray: BattleUiFile[] = []
  const trayOff = findSheet(r, TAG_TRAY, 0x200)
  const trayBalls = findRawSheet(r, TAG_TRAY_BALLS, 0x80)
  if (trayOff >= 0 && trayBalls >= 0) {
    tray.push({ name: 'ui-tray.png', data: encodePngRgba(TRAY_W, 8, renderStrip(decompressLz77(r.rom, trayOff), 16, boxPal)) })
    tray.push({ name: 'ui-tray-balls.png', data: encodePngRgba(32, 8, renderStrip(r.rom.subarray(trayBalls, trayBalls + 0x80), 4, barPal)) })
  }
  for (const [name, tag] of emerald ? ([['ui-box-player-double.png', TAG_BOX_PLAYER], ['ui-box-foe-double.png', TAG_BOX_OPPONENT]] as const) : []) {
    const at = findSheet(r, tag, 0x800)
    if (at >= 0) tray.push({ name, data: encodePngRgba(128, 32, renderBox(decompressLz77(r.rom, at), 4, boxPal)) })
  }
  const statusColors = emerald ? EMERALD_STATUS.map((c): [number, number] => [c, barPal[3]]) : STATUS_COLORS
  return [
    ...tray,
    { name: 'ui-box-player.png', data: encodePngRgba(128, 64, renderBox(decompressLz77(r.rom, player), 8, boxPal)) },
    { name: 'ui-box-foe.png', data: encodePngRgba(128, 32, renderBox(decompressLz77(r.rom, foe), 4, boxPal)) },
    { name: 'ui-status.png', data: encodePngRgba(UI_STATUS_W, 8, renderStatus(elements, barPal, statusColors)) },
    { name: 'ui-caught.png', data: encodePngRgba(8, 8, renderStrip(elements.subarray(CAUGHT_TILE * 32), 1, barPal)) },
    {
      name: 'ui-elements.png',
      data: encodePngRgba(UI_ELEMENTS_W, UI_ELEMENTS_H, renderElements(elements, barPal, boxPal))
    }
  ]
}
