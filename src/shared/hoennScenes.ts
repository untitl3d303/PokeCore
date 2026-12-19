// Scènes de Hoenn faites de specials purement visuels : secousse de l'écran (ShakeCamera : Tour Mirage, Chutes Météore...)
// et effets de la Tour Mirage qui s'effondre. La secousse est jouée ; le reste est décoratif (le script pose lui-même
// les variables et les drapeaux : VAR_MIRAGE_TOWER_STATE, fossiles cachés).
import { EM_SPECIAL_ONLY } from './specialMap'

const em = (n: number): number => EM_SPECIAL_ONLY + n

export const EM_SHAKE_CAMERA = em(312) // ShakeCamera : VAR_0x8004 vertical, 0x8005 horizontal, 0x8006 secousses, 0x8007 délai (images)
export const EM_MIRAGE_SHAKE = em(484) // StartMirageTowerShake : la tour tremble avant de s'effacer
export const EM_CABLE_CAR_WARP = em(154) // CableCarWarp : destination du téléphérique (lue dans la ROM par main/gbaCableCar)
export const EM_CABLE_CAR = em(155) // CableCar : trajet puis changement de carte (machine à scripts)
export const EM_SET_ROUTE119_WEATHER = em(326) // SetRoute119Weather : météo choisie = cycle de la Route 119 (jamais en venant du dehors)
export const EM_SET_ROUTE123_WEATHER = em(327) // SetRoute123Weather : cycle météo de la Route 123 (jamais en venant du dehors)
export const EM_RESET_HEAL_DEWFORD = em(520) // ResetHealLocationFromDewford : lieu de soin Myokara -> Clémenti (évite un blocage sans bateau)
export const EM_ABNORMAL_WEATHER = [em(491), em(492)] // CreateAbnormalWeatherEvent, GetAbnormalWeatherMapNameAndType : Institut météo après la Ligue
export const TRAINER_ID_DIGIT = 147 // GetPlayerTrainerIdOnesDigit (EM150, même numéro que Rouge Feu) : dernier chiffre du numéro de dresseur (baie du jour, Route 120)
export const ROTATING_GATE_SPECIALS = [em(204), em(205)] // RotatingGate_InitPuzzle / InitPuzzleAndGraphics : la scène des portes tournantes (renderer rotGateFx) s'installe seule à l'entrée de la carte
export const EM_DO_ORB_EFFECT = em(284) // DoOrbEffect : lueur de l'orbe (Repaire Magma, Caverne Fondmer, Atalanopolis) ; VAR_RESULT = 1 rouge, sinon bleu
export const EM_FADE_ORB_EFFECT = em(285) // FadeOutOrbEffect : la lueur s'éteint
export const CAMERA_SPECIALS = { spawn: [275, em(278)], remove: [276, em(279)] } // SpawnCameraObject / RemoveCameraObject : Rouge Feu 275/276, Emeraude 278/279 (specials.inc de la serie) ; objet camera local 127
export const ORB_SPECIALS = [EM_DO_ORB_EFFECT, EM_FADE_ORB_EFFECT]
export const EM_STORE_PLAYER_COORDS = em(146) // StorePlayerCoordsInVars : VAR_0x8004 = x, VAR_0x8005 = y de la case du joueur (machine à scripts)
export const EM_LEGENDARY_BATTLE = em(314) // BattleSetup_StartLegendaryBattle : combat du setwildbattle, VAR_RESULT comme le 312 de Rouge Feu (machine à scripts)
export const EM_RAYQUAZA_SCENE = em(508) // Script_DoRayquazaScene : VAR_0x8004 = vrai avec Rayquaza, faux = duel seul (renderer raySceneFx ; le script regle objets, meteo, cris)
export const SHAKE_SPECIALS = [EM_SHAKE_CAMERA, EM_MIRAGE_SHAKE]

export const SCENE_NO_EFFECT: Record<number, string> = {
  332: 'Script_FadeOutMapMusic : le script relance sa musique ensuite (fadenewbgm)',
  [em(286)]: 'WaitWeather : le changement de météo est déjà affiché quand le script continue',
  [ROTATING_GATE_SPECIALS[0]]: 'RotatingGate_InitPuzzle : orientations de départ, remises par la scène à chaque entrée dans la carte',
  [ROTATING_GATE_SPECIALS[1]]: 'RotatingGate_InitPuzzleAndGraphics : sprites des portes créés par la scène (renderer rotGateFx)',
  [EM_CABLE_CAR_WARP]: 'CableCarWarp : la destination est lue au moment du trajet (EM155)',
  [em(411)]: 'DoMirageTowerCeilingCrumble : débris du plafond (décor seul, la secousse précède)',
  [em(413)]: 'StartPlayerDescendMirageTower : le joueur s\'enfonce dans le sable (décor seul)',
  [em(483)]: 'StartMirageTowerDisintegration : la tour se désagrège (la carte sans tour la remplace)',
  [em(485)]: 'StartMirageTowerFossilFallAndSink : le fossile non choisi tombe (décor seul)'
}

// Durée (ms) et amplitude (fraction de l'écran) d'une secousse : `shakes` allers-retours espacés de `delay` images à 60 Hz.
export function shakeParams(vertical: number, horizontal: number, shakes: number, delay: number): { ms: number; intensity: number } {
  const ms = Math.max(200, Math.min(4000, Math.round(((shakes || 8) * (delay || 3) * 1000) / 60)))
  const px = Math.max(vertical, horizontal, 1)
  return { ms, intensity: Math.min(0.03, px / 160) }
}
