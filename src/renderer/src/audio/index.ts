import { pcmFloats } from './pcm'
import { legendaryKind } from '@shared/battleBg'
import { NATIONAL_COUNT, nationalOf } from '@shared/dexOrder'
import { cryIndex, type AudioIndex } from '@shared/m4a/index'
import { TRAY_SE, TRAY_SE_EMERALD } from '@shared/battleIntro'
import { BALL_SE, BALL_SE_EMERALD, ballSeOf, type BallSe } from '@shared/ballAnim'
import { M4aRom } from '@shared/m4a/rom'
import { SongRender, renderSample, type RenderedSong } from '@shared/m4a/render'
import { readCry } from '@shared/m4a/voice'
import type { DsSe } from '@shared/dsEffect/bundle'
import { GEN4_CRY_ID, GEN4_EYES_ID, GEN4_FIRST_SEQ, GEN4_SPECIAL_ID } from '@shared/gen4Songs'
import { dsLevel } from '@shared/dsSoundPlates'
import { Ambient } from './ambient'
import { Platine } from './platine'

type PcmSe = DsSe
/** Bruitage en cours : arrêt (court fondu) ou glissement d'un réglage en sec secondes. */
export interface PcmSeHandle {
  stop(): void
  slide(param: 'pitch' | 'volume' | 'pan', from: number, to: number, sec: number): void
}

// API du son du jeu. La musique, les effets et les cris sont rendus à partir de la ROM du joueur (lue en local) puis joués par WebAudio.
//   audio.playSong(id, { loop })   musique (id = numéro de chanson de la ROM, ex. audio.mapMusic(group, index))
//   audio.stopSong(fadeMs)         arrête la musique avec un fondu
//   audio.playSe(id)               effet sonore ou jingle (chanson de la table) joué une fois
//   audio.playCry(species)         cri d'un monstre (numéro national : 1 à 386)
//   audio.setVolume(music, effects) volumes de 0 à 1 (gardés dans le navigateur)
const KEY = 'pokecoop-audio'
const RATE = 48000

// Numéros de chanson (table de la ROM) des effets utiles du jeu.
export const SE = {
  healFanfareEmerald: 368, // Émeraude : même fanfare, autre numéro (MUS_HEAL de la décompilation)
  healFanfare: 256, // fanfare de soin (vérifiée : script de Maman « playfanfare 256 » puis soin, et code de la machine du Centre)
  // Sons d'interface vérifiés dans le code ROM FR (appels de PlaySE 0x80722F0, liste : scripts/secalls.mjs) :
  // 5 = page de texte suivante (attente ▼ 0x80055A0), parler / lire (0x80582BC), curseur, valider et fermer du menu Start (0x806F2A4) ;
  // 6 = ouverture du menu Start (0x80582A8) ; PC : 4 allumage / 3 extinction (script standard du PC 0x168D27).
  select: 5,
  winOpen: 6,
  pcOn: 4,
  pcOff: 3,
  wallHit: 7,
  // Portes : GetDoorSoundEffect (0x805B424) rend 241 pour une porte normale, 18 pour une coulissante (8 = ancienne porte de Rubis/Saphir).
  door: 241,
  exit: 9,
  warpIn: 45, // dalles de teleportation d'Emeraude (SE_WARP_IN de la decompilation, DoTeleportTileWarp) ; seulement joue la-bas
  ledge: 10,
  gearHigh: 906, // vélo de Sinnoh (sons de la ROM DS seulement : voir GEN4_ALIAS)
  gearLow: 907,
  mudSlip: 908,
  bikeHop: 34, // saut / sautillé du Vélo Cross (Émeraude : SE_BIKE_HOP de la décompilation ; chanson 34 vérifiée dans les deux ROM)
  lavaFall: 39, // piétinement sur la case trou de l'arène de Vermilava (SE_LAVARIDGE_FALL_WARP de la décompilation) ; seulement joué là-bas
  explosion: 178, // jaillissement du geyser de Vermilava (SE_M_EXPLOSION)
  fall: 37, // rocher qui tombe dans un trou (PlaySE 37 dans 0x806DE4C)
  notEffective: 12,
  effective: 13,
  superEffective: 14,
  ballOpen: 15,
  faint: 16,
  flee: 17,
  slidingDoor: 18,
  ball: 23,
  eggHatch: 106, // effet d'éclosion (SE_TAMAGO de la décompilation ; entrée 106 de la table des chansons vérifiée : effet, lecteur 1)
  exp: 33,
  // jingles appelés par le code de la ROM FR (vérifié : appels de PlayFanfare / PlayBGM relevés par scripts/songcalls.mjs)
  levelUp: 257, // montée de niveau (combat, Super Bonbon)
  evolved: 259, // « X a évolué en Y ! »
  caughtIntro: 319 // monstre capturé
} as const

// Musiques de scènes (ROM FR, appels PlayBGM 0x80722C4 vérifiés) : évolution 263 puis 264 ; nouvelle partie : 323 (commandes), 324 (aide)
// et 325 avant le Prof., puis 292 pendant tout son discours (0x812F942) ; à la fin la musique s'éteint en fondu (pas de chanson).
export const SCENE_BGM = { evolutionIntro: 263, evolution: 264, oakInstruct: 323, oakHelp: 324, oakIntro: 292 } as const

// Musiques de combat : lues dans le code de la ROM active (src/main/gbaBattleMusic.ts, IPC getWildMusic / getTrainerMusic).
// Repli (vieux cache) = valeurs de Rouge Feu FR : combat 298 sauvage / 296-299 dresseur ; victoire 311 sauvage / 310 dresseur / 312 chef ; rencontre 283-285.
export const BATTLE_BGM = { wild: 298, trainer: 297, victoryWild: 311, victoryTrainer: 310 } as const
// 322 = musique de capture de Rouge Feu (suit le jingle 319, joué par la Ball en Rouge Feu seulement)
const CAUGHT_BGM = 322
const BASE_BATTLE_SONGS = [298, 297, 296, 299, 311, 310, 312, 283, 284, 285, 319, CAUGHT_BGM]
const BATTLE_SONGS = new Set<number>(BASE_BATTLE_SONGS)
const BALL_IDS = [BALL_SE, BALL_SE_EMERALD].flatMap((b) => [b.throw, b.absorb, ...b.bounce, b.shake, b.caught, b.open])
const basePinned = (): string[] => [...Object.values(SE), ...BALL_IDS, ...Object.values(TRAY_SE_EMERALD), ...BASE_BATTLE_SONGS].map((id) => 's' + id)
const PINNED = new Set(basePinned())
type WildMusic = Awaited<ReturnType<typeof window.api.getWildMusic>>
// musiques de combat de la ROM : ajoutées aux chansons de combat (gardées en mémoire, la carte reprend après elles)
async function romWildMusic(): Promise<WildMusic> {
  const m = await window.api.getWildMusic().catch(() => null)
  for (const id of m?.songs ?? []) {
    BATTLE_SONGS.add(id)
    PINNED.add('s' + id)
  }
  return m
}

// Modes de cri lus dans PlayCryInternal (ROM FR 0x8071F9C) : durée tenue (images), relâchement, hauteur, cri à l'envers, volume.
interface CryMode {
  length: number
  release: number
  pitch: number
  reverse?: boolean
  volume: number
}
const CRY_MODES: Record<number, CryMode> = {
  0: { length: 140, release: 0, pitch: 15360, volume: 120 }, // normal
  1: { length: 20, release: 225, pitch: 15360, volume: 120 }, // combat double
  2: { length: 140, release: 225, pitch: 15600, volume: 90 }, // rencontre
  3: { length: 50, release: 200, pitch: 15800, volume: 90 }, // aigu (Grondement)
  4: { length: 25, release: 100, pitch: 15600, reverse: true, volume: 90 }, // écho, début (Mégaphone)
  5: { length: 140, release: 200, pitch: 14440, volume: 120 }, // K.O.
  6: { length: 140, release: 220, pitch: 15555, volume: 90 }, // écho, fin
  7: { length: 10, release: 100, pitch: 14848, volume: 120 }, // Hurlement 1
  8: { length: 60, release: 225, pitch: 15616, volume: 120 }, // Hurlement 2
  9: { length: 15, release: 125, pitch: 15200, reverse: true, volume: 120 }, // Rugissement 1
  10: { length: 100, release: 225, pitch: 15200, volume: 120 }, // Rugissement 2
  11: { length: 20, release: 225, pitch: 15000, volume: 120 }, // faible, double
  12: { length: 140, release: 0, pitch: 15000, volume: 120 } // faible
}

// Volume général à 100 % = ancien 60 % (au-delà, le son saturait).
const MASTER_MAX = 0.6

interface Volumes {
  master: number // volume général (multiplie musique et effets)
  music: number
  effects: number
}

function loadVolumes(): Volumes {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Volumes> | null
    if (raw) return { master: clamp(raw.master ?? 1), music: clamp(raw.music ?? 0.7), effects: clamp(raw.effects ?? 0.8) }
  } catch {
    // pas de stockage : valeurs par défaut
  }
  return { master: 1, music: 0.7, effects: 0.8 }
}

const clamp = (v: number): number => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0))

class GameAudio {
  private ctx: AudioContext | null = null
  private musicGain: GainNode | null = null
  private duckGain: GainNode | null = null
  private fxGain: GainNode | null = null
  private masterGain: GainNode | null = null
  private vol = loadVolumes()
  private musicOn = true // mode 2J scindé : une seule des deux parties joue sa musique
  private rom: M4aRom | null = null
  private index: AudioIndex | null = null
  private loading: Promise<boolean> | null = null
  private cache = new Map<string, AudioBuffer>()
  /** Musique en cours ; `lead` : seulement ses premières secondes, la suite arrive (durée ; `over` : déjà finies). */
  private current: { id: number; src: AudioBufferSourceNode; gain: GainNode; at: number; lead?: { sec: number; over: boolean } } | null = null
  private wanted = -1
  private listeners = new Set<() => void>()
  /** Parties de Sinnoh : le son vient de la ROM Platine (audio/platine.ts). */
  private ds = new Platine(() => this.context())
  private dsBattle: number[] = []
  private dsMap: { group: number; index: number } | null = null

  /** La partie est-elle passée à Sinnoh, ou l'a-t-elle quittée ? Alors tout s'arrête et repart de la bonne ROM. */
  private async syncDs(): Promise<void> {
    if (!(await this.ds.refresh())) return
    this.stopSong(0)
    this.stopSe()
    this.ambient.stop()
    this.mapOverride = null
    this.dsMap = null
    this.radioOff(false)
    for (const id of this.dsBattle) BATTLE_SONGS.delete(id)
    this.dsBattle = this.ds.battleSongs
    for (const id of this.dsBattle) BATTLE_SONGS.add(id)
  }

  /** Radio de Johto : son air (-1 : silence) remplace celui de la carte tant que la carte garde la même musique. */
  private radio: { song: number; base: number } | null = null
  onRadioStop: (() => void) | null = null
  async radioPlay(song: number): Promise<void> {
    const at = this.dsMap
    const base = this.radio?.base ?? (this.ds.on && at ? await this.ds.map(at.group, at.index, false, false) : null)
    if (base === null) return
    this.radio = { song, base }
    if (song < 0) this.stopSong(200)
    else await this.playSong(song, { loop: true, fadeMs: 100 })
  }

  /** Radio coupée ; `restore` remet aussitôt la musique de la carte. */
  radioOff(restore: boolean): void {
    if (!this.radio) return
    this.radio = null
    this.onRadioStop?.()
    if (restore && this.dsMap) void this.enterMap(this.dsMap.group, this.dsMap.index)
  }

  /** Bruit continu du terrain (pluie de Johto) : voir audio/ambient.ts. */
  readonly ambient = new Ambient(async (id) => {
    const song = this.ds.on ? await this.ds.song(id, true) : null
    if (!song) return null
    const ctx = this.context()
    const src = ctx.createBufferSource()
    src.buffer = song.buf
    src.loop = song.loopEnd > 0
    src.loopStart = Math.max(0, song.loopStart)
    src.loopEnd = song.loopEnd
    const g = ctx.createGain()
    g.gain.value = 1.7 // rendu comme une musique : remonté au niveau des bruitages
    src.connect(g)
    this.out(g, 0)
    src.start()
    return () => src.stop()
  })

  /** Surf (Sinnoh) : la musique change quand on entre dans l'eau ou qu'on en sort. */
  private surfProbe: (() => boolean) | null = null
  private surfTimer: ReturnType<typeof setInterval> | null = null
  private surfed = false
  private gbaSurf: boolean | null = null
  setSurfProbe(probe: (() => boolean) | null): void {
    this.surfProbe = probe
    if (this.surfTimer) clearInterval(this.surfTimer)
    this.gbaSurf = null
    this.surfTimer = null
    if (!probe) return
    this.surfTimer = setInterval(() => {
      const at = this.dsMap
      if (!this.ds.on) {
        // Rouge Feu, Émeraude : se mettre à l'eau ou en sortir oublie la musique retenue
        const on = probe()
        if (this.gbaSurf !== null && on !== this.gbaSurf) this.saved = null
        this.gbaSurf = on
        return
      }
      if (!at || probe() === this.surfed) return
      if (this.current && BATTLE_SONGS.has(this.current.id)) return
      void this.enterMap(at.group, at.index)
    }, 250)
  }

  private async init(): Promise<boolean> {
    if (this.rom && this.index) return true
    if (!this.loading) {
      this.loading = (async () => {
        try {
          const [bytes, index] = await Promise.all([window.api.getRomBytes(), window.api.getAudioIndex()])
          if (!bytes || !index) return false
          this.rom = new M4aRom(bytes)
          this.index = index
          this.romSha1 = index.sha1
          void this.preload()
          return true
        } catch {
          return false
        }
      })()
    }
    const ok = await this.loading
    if (!ok) this.loading = null
    return ok
  }

  private context(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext()
      this.musicGain = this.ctx.createGain()
      this.duckGain = this.ctx.createGain()
      this.duckGain.connect(this.musicGain)
      this.fxGain = this.ctx.createGain()
      this.musicGain.gain.value = this.musicLevel()
      this.fxGain.gain.value = this.vol.effects
      // Sortie : adoucit les aigus durs de la console, puis limiteur pour que rien ne sature quand tout joue ensemble.
      const lp = this.ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 9000
      const comp = this.ctx.createDynamicsCompressor()
      comp.threshold.value = -12
      comp.knee.value = 24
      comp.ratio.value = 3
      comp.attack.value = 0.01
      comp.release.value = 0.25
      const master = this.ctx.createGain()
      master.gain.value = 0.4
      this.masterGain = this.ctx.createGain()
      this.masterGain.gain.value = this.vol.master * MASTER_MAX
      this.musicGain.connect(lp)
      this.fxGain.connect(lp)
      lp.connect(comp)
      comp.connect(master)
      master.connect(this.masterGain)
      this.masterGain.connect(this.ctx.destination)
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume()
    return this.ctx
  }

  /** sorties réglées par les volumes du jeu, pour les sons joués ailleurs (gen7Sound) */
  outputs(): { ctx: AudioContext; music: AudioNode; effects: AudioNode } {
    const ctx = this.context()
    return { ctx, music: this.musicGain!, effects: this.fxGain! }
  }

  private toBuffer(r: RenderedSong): AudioBuffer {
    const b = this.context().createBuffer(2, r.left.length, r.sampleRate)
    b.copyToChannel(new Float32Array(r.left), 0)
    b.copyToChannel(new Float32Array(r.right), 1)
    return b
  }

  /** Rend une chanson par tranches pour ne pas figer l'écran. */
  private async renderSong(id: number): Promise<{ buf: AudioBuffer; loopStart: number; loopEnd: number } | null> {
    if (this.ds.on) {
      const ds = await this.ds.song(id)
      if (ds !== undefined) return ds
    }
    if (!(await this.init()) || !this.rom || !this.index) return null
    if (id < 0 || id >= this.index.songCount) return null
    const off = this.rom.ptr(this.index.songTable + id * 8)
    if (off < 0 || this.index.songTracks[id] === 0) return null
    const key = 's' + id
    const cached = this.cache.get(key)
    const meta = this.loops.get(key)
    if (cached && meta) {
      // dernière utilisation : passe en fin de file (les sons oubliés en premier sont les moins utilisés)
      this.cache.delete(key)
      this.cache.set(key, cached)
      return { buf: cached, ...meta }
    }
    // réverbération de l'en-tête (écho de ~0,1 s du moteur m4a) : effets et jingles seulement (lecteurs 1 à 3) ;
    // les musiques de fond (lecteur 0) restent sans, en attendant une écoute comparée
    const player = this.rom.u16(this.index.songTable + id * 8 + 4)
    const job = new SongRender(this.rom, off, RATE, 600, player !== 0)
    // tranches de ~6 ms (avant : 400 tops = 100 à 140 ms d'écran figé, visible à l'entrée en combat)
    for (;;) {
      const end = performance.now() + 6
      let done = false
      while (!done && performance.now() < end) done = job.run(8)
      if (done) break
      await new Promise((res) => setTimeout(res, 0))
    }
    const r = job.result()
    if (!r) return null
    const buf = this.toBuffer(r)
    const lp = { loopStart: r.loopStart >= 0 ? r.loopStart / r.sampleRate : -1, loopEnd: r.loopEnd >= 0 ? r.loopEnd / r.sampleRate : -1 }
    this.cache.set(key, buf)
    this.loops.set(key, lp)
    // effets d'interface et musiques de combat jamais oubliés (sinon les sons d'attaques les chassaient et le combat suivant ramait)
    if (this.cache.size > 64) {
      for (const k of this.cache.keys()) {
        if (PINNED.has(k)) continue
        this.cache.delete(k)
        this.loops.delete(k)
        break
      }
    }
    return { buf, ...lp }
  }
  private loops = new Map<string, { loopStart: number; loopEnd: number }>()

  /** Musique de combat : sauvage, ou dresseur (selon sa classe). La carte reprend sa musique à la fin (restoreMapMusic). */
  private battleToken = 0
  async battleMusic(trainerId?: number, legendaryDex?: number): Promise<void> {
    this.radioOff(false) // un combat coupe la radio
    this.battleToken++ // un nouveau combat annule toute remise de la musique de carte en attente
    // les deux questions partent ensemble : la préparation de la transition, demandée juste après, bouche la file
    const [, m] = await Promise.all([this.syncDs(), this.ds.battle(trainerId, legendaryDex, true)])
    if (this.ds.on) {
      this.pinch = m?.pinch === undefined ? null : { alarm: m.pinch, battle: m.battle, on: false }
      if (m) await this.playSong(m.battle, { loop: true, fadeMs: 150 })
      return
    }
    const wildM = await romWildMusic()
    let id: number = wildM?.wild ?? BATTLE_BGM.wild
    const kind = legendaryDex === undefined ? null : legendaryKind(legendaryDex) // Kyogre / Groudon, Regi : musique propre
    if (kind === 'regi') id = wildM?.regi ?? id
    else if (kind) id = wildM?.kyogreGroudon ?? id // Rayquaza : même morceau que Kyogre / Groudon
    if (trainerId !== undefined) {
      const m = await window.api.getTrainerMusic(trainerId).catch(() => null)
      id = m?.battle ?? BATTLE_BGM.trainer
    }
    await this.playSong(id, { loop: true, fadeMs: 150 })
  }

  // Unys : musiques du combat en cours, pour l'alerte des PV bas
  private pinch: { alarm: number; battle: number; on: boolean } | null = null

  async lowHpMusic(on: boolean): Promise<void> {
    const p = this.pinch
    if (!p || p.on === on) return
    p.on = on
    await this.playSong(on ? p.alarm : p.battle, { loop: true })
  }

  /** Musique de victoire (jouée une fois, la carte reprend à la fermeture du combat). */
  async victoryMusic(trainerId?: number): Promise<void> {
    this.battleToken++
    this.pinch = null
    if (this.ds.on) {
      const m = await this.ds.battle(trainerId)
      if (m) await this.playSong(m.victory, { loop: true, fadeMs: 150 })
      return
    }
    let id: number = (await romWildMusic())?.victoryWild ?? BATTLE_BGM.victoryWild
    if (trainerId !== undefined) {
      const m = await window.api.getTrainerMusic(trainerId).catch(() => null)
      id = m?.victory ?? BATTLE_BGM.victoryTrainer
    }
    await this.playSong(id, { loop: false, fadeMs: 150 })
  }

  /** Capture réussie : jingle puis musique de capture (la carte reprend à la fermeture du combat). */
  async caughtMusic(): Promise<void> {
    this.battleToken++
    this.pinch = null
    if (this.ds.on) {
      // Platine : pas de jingle à part, la musique de victoire sur un sauvage le contient
      const m = await this.ds.battle()
      if (m) await this.playSong(m.victory, { loop: true, fadeMs: 150 })
      return
    }
    const caught = (await romWildMusic())?.caught ?? CAUGHT_BGM
    // jingle de la Ball (319) : Rouge Feu seulement ; Émeraude enchaîne directement sur sa musique de capture
    if (caught === CAUGHT_BGM) await this.playChain(SE.caughtIntro, CAUGHT_BGM)
    else await this.playSong(caught, { loop: true, fadeMs: 150 })
  }

  /** Musique de rencontre d'un dresseur (quand il vous repère), avant le combat. */
  async trainerEncounter(trainerId: number): Promise<void> {
    this.radioOff(false)
    await this.syncDs()
    if (this.ds.on) {
      const id = await this.ds.encounter(trainerId)
      if (id !== null) await this.playSong(id, { loop: true, fadeMs: 150 })
      return
    }
    const m = await window.api.getTrainerMusic(trainerId).catch(() => null)
    if (m) await this.playSong(m.encounter, { loop: true, fadeMs: 150 })
  }

  /** Après un combat : la musique de la carte revient (sauf si une autre carte l'a déjà remplacée). */
  async restoreMapMusic(group: number, index: number): Promise<void> {
    const token = this.battleToken
    const asked = this.asked
    const id = await this.mapMusic(group, index)
    if (id === null) return
    await new Promise((r) => setTimeout(r, 250))
    if (token !== this.battleToken) return // un combat a (re)démarré entre-temps : on garde sa musique
    if (asked !== this.asked) return // un script a demandé sa musique entre-temps, peut-être pas encore prête
    if (this.current && !BATTLE_SONGS.has(this.current.id)) return
    await this.playSong(id, { loop: true, fadeMs: 400 }, true)
  }

  /** Prépare les effets courts à l'avance : sinon le premier « porte » arrive en retard (le rendu se fait à la demande). */
  private preloading: Promise<void> | null = null

  private preload(onProgress?: (done: number, total: number) => void): Promise<void> {
    if (this.preloading) return this.preloading
    this.preloading = (async () => {
      const ids = [...Object.values(SE), ...BATTLE_SONGS]
      let done = 0
      for (const id of ids) {
        try {
          await this.renderSong(id)
        } catch {
          // effet absent : ignoré
        }
        done++
        this.progress?.(done, ids.length)
        await new Promise((r) => setTimeout(r, 0)) // laisse respirer l'affichage entre deux rendus
      }
    })()
    return this.preloading
  }

  private progress: ((done: number, total: number) => void) | null = null

  /** ROM dont le son est chargé (empreinte sha1) : une partie d'une autre ROM (Rouge Feu <-> Émeraude) relit tout,
   * sinon les numéros de sons de l'une jouaient ceux de l'autre (camion d'Émeraude à la capture en Rouge Feu). */
  private romSha1: string | undefined
  private async followActiveRom(): Promise<void> {
    await this.syncDs()
    if (!this.loading) return
    await this.loading
    const idx = await window.api.getAudioIndex().catch(() => null)
    if (!this.index || idx?.sha1 === this.romSha1) return
    this.stopSong(0)
    this.stopSe()
    this.rom = null
    this.index = null
    this.romSha1 = undefined
    this.loading = null
    this.preloading = null
    this.cache.clear()
    this.loops.clear()
    this.mapOverride = null
    BATTLE_SONGS.clear()
    for (const id of BASE_BATTLE_SONGS) BATTLE_SONGS.add(id)
    PINNED.clear()
    for (const k of basePinned()) PINNED.add(k)
  }

  /** Attend que le son soit prêt (écran de chargement). Ne bloque jamais plus de maxMs. */
  async whenReady(onProgress: (done: number, total: number) => void, maxMs = 15000): Promise<void> {
    this.progress = onProgress
    const work = (async () => {
      await this.followActiveRom()
      if (this.ds.on) await this.ds.warm()
      else if (await this.init()) await this.preload()
    })()
    await Promise.race([work, new Promise((r) => setTimeout(r, maxMs))])
    this.progress = null
  }

  /** Numéro de la musique d'une carte (null si inconnu). */
  async mapMusic(group: number, index: number, plain = false): Promise<number | null> {
    await this.syncDs()
    if (this.ds.on) {
      this.dsMap = { group, index }
      this.surfed = this.surfProbe?.() ?? false
      if (this.radio) {
        if ((await this.ds.map(group, index, false, false)) === this.radio.base) return this.radio.song < 0 ? null : this.radio.song
        this.radioOff(false)
      }
      return this.ds.map(group, index, this.surfed, this.mapOverride !== null)
    }
    if (!(await this.init()) || !this.index) return null
    return (plain ? null : this.saved) ?? this.mapOverride ?? this.index.mapMusic[`${group}-${index}`] ?? null
  }

  /** Chanson qui remplace celle des cartes (vélo : comme la « musique sauvegardée » de la ROM) ; null = musique de la carte. */
  private mapOverride: number | null = null
  /** Musique retenue par un script (Rouge Feu, Émeraude) ; 0 ou 0xFFFF : aucune. Elle n'en change pas la chanson en cours. */
  private saved: number | null = null
  setSavedMusic(id: number | null): void {
    this.saved = id !== null && id > 0 && id < 0xffff ? id : null
  }

  setMapMusicOverride(id: number | null): boolean {
    const changed = this.mapOverride !== id
    if (changed) this.saved = null // monter à vélo ou en descendre remplace la musique retenue
    this.mapOverride = id
    return changed
  }

  /** Musique en deux temps, comme le jeu : une intro jouée une fois, puis la boucle (ex. évolution 263 -> 264). */
  private songSeq = 0
  async playChain(first: number, next: number): Promise<void> {
    if (this.ds.on) return this.playSong(next, { loop: true, fadeMs: 150 }) // Platine : une seule musique, qui boucle
    await this.playSong(first, { loop: false, fadeMs: 150 })
    const seq = this.songSeq // relu après playSong : une autre demande de chanson annule la suite
    if (this.current?.id !== first) return
    const off = this.onSongEnd(() => {
      off()
      if (seq === this.songSeq) void this.playSong(next, { loop: true, fadeMs: 0 })
    })
  }

  /** Demandes de musique hors musique de carte : celle d'une carte, demandée avant, ne passe pas par-dessus. */
  private asked = 0
  async playSong(id: number, opts: { loop?: boolean; fadeMs?: number } = {}, fromMap = false): Promise<void> {
    // scripts de Sinnoh : rencontre d'un dresseur, ou musique imposée qui remplace celle des cartes
    if (this.ds.on && id >= GEN4_EYES_ID) return this.trainerEncounter(id - GEN4_EYES_ID)
    if (this.ds.on && id >= GEN4_SPECIAL_ID) {
      this.ds.special = id - GEN4_SPECIAL_ID
      if (this.dsMap) await this.enterMap(this.dsMap.group, this.dsMap.index)
      return
    }
    this.songSeq++
    if (!fromMap) this.asked++
    if (this.current?.id === id) {
      // même chanson déjà en cours : elle continue (annule une autre chanson demandée entre-temps), volume rétabli si un script l'avait baissé
      this.wanted = id
      this.fadeMusic(false, opts.fadeMs ?? 300)
      return
    }
    this.wanted = id
    // musique DS pas encore prête : ses premières secondes partent tout de suite, la suite s'y colle à l'échantillon près
    const lead = this.ds.on ? await this.ds.head(id) : null
    if (this.wanted !== id) return
    if (lead) {
      this.fadeOut(opts.fadeMs ?? 300)
      this.startSong(id, lead, null, true)
    }
    const song = await this.renderSong(id)
    if (this.wanted !== id) return
    if (!song) {
      // séquence vide de la ROM DS (silence d'une carte ou d'un script) : la musique d'avant s'arrête
      if (this.ds.on && id >= GEN4_FIRST_SEQ) this.fadeOut(opts.fadeMs ?? 300)
      return
    }
    const loop = (opts.loop ?? true) && song.loopEnd > 0 ? { start: Math.max(0, song.loopStart), end: song.loopEnd } : null
    if (lead && this.current?.id === id && this.current.lead) return this.joinSong(song.buf, loop)
    // fondu de l'ancienne chanson sans toucher à `wanted` (avant : stopSong le remettait à -1, et la même musique repartait du début à chaque carte)
    this.fadeOut(opts.fadeMs ?? 300)
    this.startSong(id, song.buf, loop)
  }

  /** Lance une chanson ; `loop` null : jouée une fois. Sans suite connue (`lead`), sa fin n'est pas celle de la chanson. */
  private startSong(id: number, buf: AudioBuffer, loop: { start: number; end: number } | null, lead = false): void {
    const ctx = this.context()
    const gain = ctx.createGain()
    gain.connect(this.duckGain as GainNode)
    gain.gain.value = this.songLevel(id)
    const at = ctx.currentTime
    const src = this.songSource(buf, loop, gain)
    src.start(at)
    this.current = { id, src, gain, at, ...(lead && { lead: { sec: buf.duration, over: false } }) }
  }

  private songSource(buf: AudioBuffer, loop: { start: number; end: number } | null, gain: GainNode): AudioBufferSourceNode {
    const src = this.context().createBufferSource()
    src.buffer = buf
    if (loop) {
      src.loop = true
      src.loopStart = loop.start
      src.loopEnd = loop.end
    }
    src.connect(gain)
    src.onended = () => {
      if (this.current?.src !== src) return
      if (this.current.lead) return void (this.current.lead.over = true)
      this.current = null
      this.wanted = -1
      this.listeners.forEach((f) => f())
    }
    return src
  }

  /** La chanson entière prend la suite de son début, au même endroit et au même volume. */
  private joinSong(buf: AudioBuffer, loop: { start: number; end: number } | null): void {
    const cur = this.current
    if (!cur?.lead) return
    const ctx = this.context()
    const { sec, over } = cur.lead
    const t = ctx.currentTime + 0.05
    if (over || t - cur.at >= sec) cur.at = t - sec // arrivée après la fin du début : on reprend là où il s'est tu
    const head = cur.src
    cur.src = this.songSource(buf, loop, cur.gain)
    cur.lead = undefined
    cur.src.start(t, t - cur.at)
    head.stop(t)
  }

  /** Danse des concours de Sinnoh : prépare la chanson d'avance, sans la jouer. */
  async warmSong(id: number): Promise<void> {
    await this.renderSong(id)
  }

  /** Danse des concours de Sinnoh : position (ms) de la chanson réellement entendue à l'instant `perf` (performance.now). */
  songClock(id: number): ((perf: number) => number) | null {
    const ctx = this.ctx
    const at = this.current?.id === id ? this.current.at : undefined
    if (!ctx || at === undefined || ctx.state !== 'running') return null
    return (perf) => {
      const out = ctx.getOutputTimestamp?.()
      const heard = out?.contextTime && out.performanceTime
        ? out.contextTime + (perf - out.performanceTime) / 1000
        : ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0) - (performance.now() - perf) / 1000
      return (heard - at) * 1000
    }
  }

  stopSong(fadeMs = 0): void {
    this.wanted = -1
    this.fadeOut(fadeMs)
  }

  /** Musique d'une carte, comme le jeu : rien ne change si c'est la chanson en cours, sinon fondu puis nouvelle chanson. */
  async enterMap(group: number, index: number, plain = false): Promise<void> {
    const asked = this.asked
    const id = await this.mapMusic(group, index, plain)
    if (id !== null && asked === this.asked) await this.playSong(id, { loop: true, fadeMs: 400 }, true)
  }

  /** Fondu des scripts DS : volume 0..127 de la console (gain au carré), en `frames` tours à 30/s ; résolu à la fin. */
  async scriptFade(volume: number, frames: number, fromZero: boolean): Promise<void> {
    const sec = frames / 30 // la DS compte en tours de 30 par seconde
    const cur = this.current
    if (cur && this.ctx) {
      const g = cur.gain.gain
      const t = this.ctx.currentTime
      const from = fromZero ? 0 : Math.sqrt(Math.max(0, g.value))
      const to = volume / 127
      g.cancelScheduledValues(t)
      g.setValueAtTime(from * from, t)
      // la console déplace le volume en ligne droite : huit segments suivent le carré
      for (let i = 1; i <= 8; i++) {
        const v = from + ((to - from) * i) / 8
        g.linearRampToValueAtTime(v * v, t + Math.max(0.01, (sec * i) / 8))
      }
    }
    if (frames > 0) await new Promise((r) => setTimeout(r, sec * 1000))
  }

  /** fadeoutbgm / fadeinbgm des scripts : baisse ou remonte le volume de la chanson en cours sans l'arrêter. */
  fadeMusic(out: boolean, fadeMs: number): void {
    const cur = this.current
    if (!cur || !this.ctx) return
    const g = cur.gain.gain
    const t = this.ctx.currentTime
    g.cancelScheduledValues(t)
    g.setValueAtTime(g.value, t)
    g.linearRampToValueAtTime(out ? 0 : this.songLevel(cur.id), t + Math.max(0.01, fadeMs / 1000))
  }

  private fadeOut(fadeMs: number): void {
    const cur = this.current
    if (!cur || !this.ctx) return
    this.current = null
    const t = this.ctx.currentTime
    cur.gain.gain.cancelScheduledValues(t)
    cur.gain.gain.setValueAtTime(cur.gain.gain.value, t)
    cur.gain.gain.linearRampToValueAtTime(0, t + Math.max(0.01, fadeMs / 1000))
    cur.src.stop(t + Math.max(0.02, fadeMs / 1000) + 0.02)
  }

  /** Effet sonore ou jingle : une chanson de la table, jouée une fois. Renvoie sa durée en secondes. */
  async playSe(id: number, pan = 0, volume = 1): Promise<number> {
    if (this.ds.on && id >= GEN4_CRY_ID && id < GEN4_SPECIAL_ID) {
      await this.playCry(id - GEN4_CRY_ID, { pan })
      return 0
    }
    const song = await this.renderSong(id)
    if (!song) return 0
    const ctx = this.context()
    const src = ctx.createBufferSource()
    src.buffer = song.buf
    const g = ctx.createGain()
    g.gain.value = 1.2 * volume // les effets de la ROM sont rendus bas : on les remonte au niveau de la musique
    src.connect(g)
    this.out(g, pan)
    src.start()
    this.playingSe.add(src)
    src.onended = () => this.playingSe.delete(src)
    return song.buf.duration
  }

  private playingSe = new Set<AudioBufferSourceNode>()

  /** Arrête les effets en cours (commande stopsound des animations). */
  stopSe(): void {
    for (const s of this.playingSe) {
      try {
        s.stop()
      } catch {
        // déjà fini
      }
    }
    this.playingSe.clear()
  }

  private pcmBuffers = new WeakMap<object, AudioBuffer>()

  /**
   * Bruitage déjà rendu (PCM stéréo, bruitages Blanc 2) avec côté (-1..1), hauteur (1/64 de demi-ton) et volume (0..127)
   * du script. Renvoie de quoi l'arrêter ou faire glisser un réglage, ou null si le son est vide.
   */
  playPcmSe(se: PcmSe, o: { pan: number; pitch: number; volume: number }): PcmSeHandle | null {
    if (!se.left.length) return null
    const ctx = this.context()
    let buf = this.pcmBuffers.get(se)
    if (!buf) {
      buf = ctx.createBuffer(2, se.left.length, se.rate)
      buf.copyToChannel(pcmFloats(se.left), 0)
      buf.copyToChannel(pcmFloats(se.right), 1)
      this.pcmBuffers.set(se, buf)
    }
    const src = ctx.createBufferSource()
    src.buffer = buf
    const g = ctx.createGain()
    const p = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null
    const rate = (v: number): number => Math.pow(2, v / 768)
    const vol = (v: number): number => Math.max(0, Math.min(127, v)) / 127
    const side = (v: number): number => Math.max(-1, Math.min(1, v)) * 0.75
    src.playbackRate.value = rate(o.pitch)
    g.gain.value = vol(o.volume)
    src.connect(g)
    if (p) {
      p.pan.value = side(o.pan)
      g.connect(p)
      p.connect(this.fxGain as GainNode)
    } else g.connect(this.fxGain as GainNode)
    src.start()
    this.playingSe.add(src)
    src.onended = () => this.playingSe.delete(src)
    return {
      stop: () => {
        const t = ctx.currentTime
        g.gain.cancelScheduledValues(t)
        g.gain.setValueAtTime(g.gain.value, t)
        g.gain.linearRampToValueAtTime(0, t + 0.03)
        try {
          src.stop(t + 0.04)
        } catch {
          // déjà fini
        }
      },
      slide: (param, from, to, sec) => {
        const [a, conv, f, v] =
          param === 'pitch' ? [src.playbackRate, rate, from, to] : param === 'volume' ? [g.gain, vol, from, to] : p ? [p.pan, side, from, to] : [null, side, 0, 0]
        if (!a) return
        const t = ctx.currentTime
        a.cancelScheduledValues(t)
        a.setValueAtTime(conv(f), t)
        a.linearRampToValueAtTime(conv(v), t + Math.max(0.001, sec))
      }
    }
  }

  // Branche un son sur la sortie des effets, placé à gauche (-1) ou à droite (1) comme le pan du jeu.
  private out(node: AudioNode, pan: number): void {
    const ctx = this.context()
    if (pan !== 0 && typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner()
      p.pan.value = Math.max(-1, Math.min(1, pan)) * 0.75 // un peu moins large que la console : reste audible au casque
      node.connect(p)
      p.connect(this.fxGain as GainNode)
    } else node.connect(this.fxGain as GainNode)
  }

  /** Prépare des effets en arrière-plan (sons des attaques) pour qu'ils partent sans délai. */
  async warmSe(ids: number[]): Promise<void> {
    for (const id of ids) {
      if (this.cache.has('s' + id)) continue
      try {
        await this.renderSong(id)
      } catch {
        // effet absent : ignoré
      }
      await new Promise((r) => setTimeout(r, 0))
    }
  }

  /** Fanfare : comme dans le jeu, la musique de fond baisse pendant le jingle puis revient. */
  async fanfare(id: number): Promise<number> {
    const dur = await this.playSe(id)
    if (!this.ctx || !this.musicGain || dur <= 0) return dur
    const g = this.musicGain.gain
    const t = this.ctx.currentTime
    g.cancelScheduledValues(t)
    g.setValueAtTime(g.value, t)
    g.linearRampToValueAtTime(this.musicLevel() * 0.12, t + 0.1)
    g.setValueAtTime(this.musicLevel() * 0.12, t + dur)
    g.linearRampToValueAtTime(this.musicLevel(), t + dur + 0.6)
    return dur // secondes
  }

  /** Numéros de sons de la Ball de la ROM de la partie (Rouge Feu ou Émeraude), après chargement du son. */
  async ballSe(): Promise<BallSe> {
    if (this.ds.on) return BALL_SE // les numéros, traduits ensuite en sons de Platine
    await this.init()
    return ballSeOf(this.index?.engine)
  }

  /** Sons du résumé d'équipe (barre, balles) de la ROM de la partie. */
  async traySe(): Promise<{ enter: number; ball: number; empty: number }> {
    if (this.ds.on) return TRAY_SE
    await this.init()
    return this.index?.engine === 'emerald' ? TRAY_SE_EMERALD : TRAY_SE
  }

  /** Effet nommé (numéros de chanson de la ROM FR vérifiés : durées et pistes cohérentes). */
  se(name: keyof typeof SE): void {
    void this.playSe(SE[name])
  }

  /** playmoncry des scripts : l'espèce est au numéro interne de la ROM. Renvoie la durée du cri en secondes. */
  async scriptCry(internal: number, mode: number): Promise<number> {
    if (!(await this.init())) return 0
    return this.playCry(nationalOf(this.index?.dexOrder, internal), { mode })
  }

  /** Combat en 3D : cri d'Ultra-Soleil d'abord ; faux = le cri du jeu. */
  cryFirst: ((species: number) => Promise<boolean>) | null = null

  /** Cri d'un monstre (numéro national). mode = mode de cri du jeu (CRY_MODES), pan de -1 à 1. Renvoie sa durée (s). */
  async playCry(species: number, opts: { mode?: number; pan?: number } = {}): Promise<number> {
    if (this.cryFirst && (await this.cryFirst(species))) return 0
    if (this.ds.on && (await this.ds.cry(species, opts.mode ?? 0, (n) => this.out(n, opts.pan ?? 0)))) return 0
    if (!(await this.init()) || !this.rom || !this.index || this.index.cryTable < 0) return 0
    const ds = species > NATIONAL_COUNT // monstre récent : cri de la ROM DS
    const i = ds ? species : cryIndex(species, this.index.dexOrder, this.index.cryIds)
    if (!ds && (i < 0 || i >= this.index.cryCount)) return 0
    const key = (ds ? 'd' : 'c') + i
    let buf = this.cache.get(key)
    if (!buf) {
      const raw = ds ? await window.api.getDsCry(species).catch(() => null) : null
      const cry = ds ? null : readCry(this.rom, this.index.cryTable, i)
      if (!raw && !cry) return 0
      const rate = raw ? raw.rate : RATE
      const pcm = raw ? pcmFloats(raw.pcm) : renderSample(cry!.sample, RATE)
      // les cris sont enregistrés à pleine puissance (crête 1.0) : on les ramène au niveau de la musique, avec un fondu aux deux bouts contre les claquements
      let pk = 0
      for (const v of pcm) pk = Math.max(pk, Math.abs(v))
      const k = pk > 0 ? 0.3 / pk : 1
      const fade = Math.min(200, pcm.length >> 2)
      for (let i = 0; i < pcm.length; i++) {
        let a = k
        if (i < fade) a *= i / fade
        else if (i >= pcm.length - fade) a *= (pcm.length - 1 - i) / fade
        pcm[i] *= a
      }
      buf = this.context().createBuffer(1, pcm.length, rate)
      buf.copyToChannel(new Float32Array(pcm), 0)
      this.cache.set(key, buf)
    }
    const m = CRY_MODES[opts.mode ?? 0] ?? CRY_MODES[0]
    if (m.reverse) {
      const rk = 'r' + key
      let rb = this.cache.get(rk)
      if (!rb) {
        const d = buf.getChannelData(0)
        rb = this.context().createBuffer(1, d.length, buf.sampleRate)
        const r = new Float32Array(d.length)
        for (let i = 0; i < d.length; i++) r[i] = d[d.length - 1 - i]
        rb.copyToChannel(r, 0)
        this.cache.set(rk, rb)
      }
      buf = rb
    }
    const ctx = this.context()
    const src = ctx.createBufferSource()
    src.buffer = buf
    // hauteur : 15360 = hauteur normale, 256 par demi-ton (valeurs du jeu)
    src.playbackRate.value = Math.pow(2, (m.pitch - 15360) / 256 / 12)
    const g = ctx.createGain()
    const t = ctx.currentTime
    const vol = m.volume / 120
    g.gain.setValueAtTime(vol, t)
    // durée tenue (images à 60/s) puis relâchement : volume x release/256 à chaque image (0 = coupure nette)
    const hold = m.length / 60
    const tau = m.release > 0 ? -1 / (60 * Math.log(m.release / 256)) : 0.01
    g.gain.setTargetAtTime(0, t + hold, tau)
    src.connect(g)
    this.out(g, opts.pan ?? 0)
    src.start()
    src.stop(t + hold + tau * 6 + 0.05)
    return Math.min(buf.duration / src.playbackRate.value, hold + tau * 6)
  }

  /** Bruit d'ambiance d'un lieu DS (plaques sonores de HeartGold) : part muet, le volume se règle ensuite. */
  async loopSe(id: number): Promise<{ volume(level: number, sec: number): void; stop(sec: number): void } | null> {
    if (!this.ds.on) return null
    const song = await this.ds.song(id, true)
    if (!song) return null
    const ctx = this.context()
    const src = ctx.createBufferSource()
    src.buffer = song.buf
    src.loop = song.loopEnd > 0
    src.loopStart = Math.max(0, song.loopStart)
    src.loopEnd = song.loopEnd
    const g = ctx.createGain()
    g.gain.value = 0
    src.connect(g)
    this.out(g, 0)
    src.start()
    // 1.7 : rendu comme une musique, remonté au niveau des bruitages (comme la pluie)
    return {
      volume: (level, sec) => this.ramp(g.gain, 1.7 * level, sec),
      stop: (sec) => {
        this.ramp(g.gain, 0, sec)
        src.stop(ctx.currentTime + sec + 0.02)
      }
    }
  }

  /** Musique baissée près d'un bruit d'ambiance (1 : normale), sans toucher au réglage du joueur. */
  duck(level: number, sec: number): void {
    if (this.duckGain) this.ramp(this.duckGain.gain, level, sec)
  }

  /** Volume imposé à une musique avant ou pendant son écoute (la télé de la chambre à Sinnoh). */
  private quiet: { id: number; level: number; heard: boolean } | null = null
  setSongVolume(id: number, volume: number): void {
    const playing = this.current?.id === id
    this.quiet = { id, level: dsLevel(volume), heard: playing }
    if (playing && this.current) this.ramp(this.current.gain.gain, this.quiet.level, 0)
  }

  private songLevel(id: number): number {
    if (this.quiet?.id === id) {
      this.quiet.heard = true
      return this.quiet.level
    }
    if (this.quiet?.heard) this.quiet = null // une autre musique a pris la suite
    return 1
  }

  private ramp(p: AudioParam, to: number, sec: number): void {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    p.cancelScheduledValues(t)
    p.setValueAtTime(p.value, t)
    p.linearRampToValueAtTime(to, t + Math.max(0.01, sec))
  }

  private musicLevel(): number {
    return this.musicOn ? this.vol.music : 0
  }

  /** Coupe ou rend la musique en fondu ; elle continue d'avancer, les effets et les cris restent. */
  setMusicOn(on: boolean): void {
    if (this.musicOn === on) return
    this.musicOn = on
    if (!this.ctx || !this.musicGain) return
    const g = this.musicGain.gain
    const t = this.ctx.currentTime
    g.cancelScheduledValues(t)
    g.setValueAtTime(g.value, t)
    g.linearRampToValueAtTime(this.musicLevel(), t + 0.25)
  }

  setVolume(music: number, effects: number, master = this.vol.master): void {
    this.vol = { master: clamp(master), music: clamp(music), effects: clamp(effects) }
    try {
      localStorage.setItem(KEY, JSON.stringify(this.vol))
    } catch {
      // réglage non gardé
    }
    if (this.musicGain) this.musicGain.gain.value = this.musicLevel()
    if (this.fxGain) this.fxGain.gain.value = this.vol.effects
    if (this.masterGain) this.masterGain.gain.value = this.vol.master * MASTER_MAX
  }

  getVolume(): Volumes {
    return { ...this.vol }
  }

  /** Appelé quand la musique se termine d'elle-même (chanson sans boucle). */
  onSongEnd(f: () => void): () => void {
    this.listeners.add(f)
    return () => this.listeners.delete(f)
  }
}

export const audio = new GameAudio()
