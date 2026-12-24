// Commandes de script de HeartGold : taille des paramètres (1 = u8, 2 = u16, 4 = u32) et jumelle de Platine.
// Tailles déduites du code de la ROM (lectures faites par chaque commande ; méthode juste à 829/840 sur Platine),
// contrôlées une par une avec la référence, puis en lisant tous les scripts jusqu'au bout (hgssScripts.test.ts).
import { extraSizes } from '../gen4/gen4ScriptOps'

export const HGSS_COMMAND_COUNT = 853

const SIZES: Record<string, string> = {
  '2': 
    '13-14 1e-22 24-26 2e-2f 3c 3f 49-4b 4e 50-51 53 55 57 59-5a 62-65 77-7b 83 8f-90 92 99 a3 a6 a8 aa ac b1-b3 ' +
    'b6-b8 bb-bc ce d4 d9-da dc de e4-e5 e8-e9 eb-ec ee f1 f3-f6 fd-fe 100-101 103-105 108 10c-10d 110-111 113-116 ' +
    '118-119 11d 121-122 124 127-129 12b 12e 131 139 13f 14c 14e 15b-15c 15f 164 166-168 16c 174-177 179 17b 182-184 ' +
    '187 18a-18b 196 19e-19f 1a3-1a4 1a7-1a9 1ab-1ad 1b5 1bd-1be 1c3 1ce 1d1 1d3 1d5 1d7-1d9 1df 1e4-1e5 1e7 1e9-1eb ' +
    '1ef-1f0 1f7 1fb-1fd 202-203 206-207 20a 20d-211 216 21b-21c 21f 221 223 225-227 22a-22c 234-235 239 23c 240 248 ' +
    '24a 24c 24e 250 254 256 25a 25c 262 264-268 26a-26b 26f-270 276 27c 280 282 286 297 299-29b 2a8-2ac 2af 2b1 2b3 ' +
    '2b5-2b9 2bf 2c2 2c4 2cd 2d0-2d1 2d7 2d9-2da 2df 2e1-2e2 2e7 2ec 2f2 2f6 2f9-2fa 302 305-306 30d 31e-321 328-329 ' +
    '32d 32f 337-338 33a 33d-345 347',
  '': 
    '0-2 15 1b 31-36 3a 3d 43 47 4d 4f 52 5b-5d 5f-61 67-68 72-73 75 96-98 9c-9d 9f-a2 a4 a7 af b5 bd db df-e0 e6-e7 ' +
    'ed f7 fb-fc 102 106-107 109-10a 10e 117 11a-11c 11e-11f 123 125 12a 12c-12d 12f-130 132 138 13a-13c 13e 140 ' +
    '143-146 149-14b 159-15a 15d-15e 16d-16e 171 178 199 19b 1af 1b4 1c1-1c2 1c5-1c7 1cb 1cf 1da-1dc 1e6 1f9 1fe ' +
    '200-201 208-209 219 224 236 23d 241-243 245 249 24b 24f 251-252 255 257-259 25b 25e-261 269 26d 275 281 289-28a ' +
    '298 29f 2a7 2bb-2bc 2be 2c5-2c7 2cb-2cc 2d6 2db 2e0 2e3 2e8 2ea-2eb 2f0 2f3-2f5 2f7-2f8 2fb-301 303-304 308 30a ' +
    '30e 318 31c-31d 322 325-326 32a 32c 32e 330 332-333 336',
  '22': 
    '3 11-12 23 27-2b 4c 54 66 69 6d 71 7c 81-82 85-86 88 8a 8d-8e 93 9b a5 a9 ab ad d3 d6 ef f9-fa ff 10b 10f 112 ' +
    '120 126 14f 154-155 158 162-163 165 169 16f-170 173 17a 17c-180 185-186 18c-18d 193 197-198 19a 1a1-1a2 1b0 ' +
    '1b2-1b3 1b6-1b8 1c4 1c9-1ca 1cc 1d2 1d4 1de 1e1 1e3 1e8 1ee 1ff 205 215 217-218 21a 220 228 22d-230 238 23a ' +
    '23e-23f 26e 274 278 27a-27b 287 28f-290 293 29d-29e 2a2 2a4-2a6 2ae 2b0 2b2 2bd 2c0 2c3 2cf 2d4 2e4 307 309 30b ' +
    '316 319 31b 323 327 32b 335 339 33b 346 348',
  '1': 
    '2c-2d 30 39 48 58 76 91 95 9e b9-ba be-c0 c9 cb-cd 134-137 13d 147-148 14d 172 190-192 1bb 1c8 1d0 1d6 1f4-1f6 ' +
    '253 26c 273 2c8-2ca 2dc 2de 30f 312 315 324 331 334 349-34a 34f 353',
  '222': 
    '46 6a-6b 7d-80 87 8b-8c 9a b4 d7-d8 152 156-157 188-189 18e 194-195 19c 1a0 1a5 1ae 1b1 1e0 1ec-1ed 1f1 20c 21e ' +
    '233 237 246 271 277 279 27d-27f 283-285 28b-28c 28e 296 2a0 2ad 2e6 2ef 2f1 313',
  '12': 
    '38 3b c1-c8 cf-d2 142 151 161 1dd 1e2 1fa 204 213 222 229 244 272 292 294 29c 2ce 2d5 2dd 2e9 311 314 317 ' +
    '34b-34d 350-352',
  '11': '4 9 b-c 42 56 84 94 141 1bf 25d 2d8 30c 310 354',
  '2222': 'ae e2-e3 ea 181 19d 1b9-1ba 1f8 231 28d 291 2a3 2e5',
  '22222': 'b0 f0 153 1c0 1f2-1f3 20b 23b 288 2a1',
  '14': '5-6 d 17-19 1c-1d',
  '122': '74 f8 150 160 16b 18f 1cd 2ba',
  '11112': '40-41 44-45 2ed-2ee',
  '4': '16 1a 6e-6f e1',
  '24': '5e 70 214 2c1 31a',
  '41': '7-8 e-f',
  '21': '6c dd 212 247',
  '1221': 'ca 1bc 34e',
  '44': 'a 10',
  '1122': '37 f2',
  '2221': '1a6 232',
  '221': '1aa 24d',
  '11222': '2d2-2d3',
  '111111': '3e',
  '222222': '89',
  '2211': 'd5',
  '22221': '133',
  '112': '16a',
  '1211': '21d',
  '1122222': '263',
  '1411': '295',
  '111122': '2b4',
  '212': '33c'
}

// Jumelles : « début-fin:première commande de Platine » (même effet, mêmes paramètres). Trouvées en comparant le code
// machine, puis relues une par une. Les mécanismes d'arène de Johto et Kanto n'en ont pas : ils sont propres à ce jeu.
const TWINS =
  '0-20:0 21:22 23:21 24-3f:23 40-6d:40 6e-73:6f 75:76 77-79:78 7d-82:7b 85-86:93 88:95 8a-8d:97 96-99:a1 9a-9b:a6 ' +
  '9c:a9 9e-a2:ab a4-a6:b1 a8-b5:b6 b7:c5 b8-ba:c7 bc-c7:cb c8-cf:d8 d2-d4:e2 d5:e5 d6-dc:e6 de-e9:ee ed-f7:118 f9:124 fb:126 ' +
  'fc-ff:12b 100:130 101-113:135 114:148 115-11a:149 11b-139:150 14c-151:177 152-15f:186 162-167:198 168-169:1a3 ' +
  '16d-171:1a8 173:1ae 175-177:1b0 179:1b4 17b-189:1b6 18a-18f:1c6 190-197:1cf 198-19b:1d9 19d-1a8:1de 1ab:1ef ' +
  '1ad:1f1 1b0-1b5:1f4 1b7:1fa 1b9-1be:1fc 1c0-1c2:203 1c3-1c5:207 1c7:20c 1c8-1ca:211 1cf-1d1:21b 1d2:21f 1d3:221 ' +
  '1d4-1da:224 1dc-1e4:22c 1e5:239 1e7-1e8:23b 1e9:23e 1ee-1f2:245 1f4-1ff:24b 202:25a 203-206:260 208-209:265 ' +
  '20a-210:268 212:270 213:273 215-218:276 219:27b 21a-221:27d 222-229:28b 22a-22d:297 22e-22f:29c 233:2a1 ' +
  '234-238:2a3 23a-248:2a9 249-24c:2b9 24e-253:2be 273-277:2c4 278-279:2cb 27a-282:2cf 283-288:2d9 289-28b:2e2 ' +
  '28e:2e9 291-292:2ee 293:2f1 294:2f3 295-297:2f5 29a:2fa 29e-2a3:2ff 2a5:306 2a6-2a8:308 2a9:30e 2aa-2ac:313 2ad-2ae:317 ' +
  '2af:31a 2b0-2b2:31c 2b3-2b8:323 2b9:32a 2bc-2be:32e 2bf-2c3:333 349-34c:33a 34e-354:341'

// Jumelles au code proche, au sens pas encore établi : à relire avant de s'y fier.
const NEAR =
  '3e 66-67 6c-6d 75 99 9b 9e a2 a4 b5 b7 e6 e8-e9 ed 103-104 108 10a-10c 10e-10f 112 14d-14e 158 15e 176 17d ' +
  '18a-18b 198-19b 19d 1a0-1a1 1bb 1be 1c8 1d1 1ee 1fe 20b-20c 20e 210 21a 221-222 227-229 22b-22c 236 ' +
  '23b 23e 240 247 24a 24f 273 275 277 279 27b 27d 27f 283 285 288 295 2a6 2ae 2b3 2b8 2bc'

const ranges = (list: string): [number, number][] =>
  list.split(' ').map((p) => {
    const [a, b = a] = p.split('-').map((h) => parseInt(h, 16))
    return [a, b]
  })

const sizes: (string | undefined)[] = []
for (const [s, list] of Object.entries(SIZES)) for (const [a, b] of ranges(list)) for (let n = a; n <= b; n++) sizes[n] = s

const twins = new Map<number, number>()
for (const part of TWINS.split(' ')) {
  const [own, pt] = part.split(':')
  for (const [a, b] of ranges(own)) for (let n = a; n <= b; n++) twins.set(n, parseInt(pt, 16) + n - a)
}
const near = new Set(ranges(NEAR).flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i)))

export const hgssParamSizes = (cmd: number): string | undefined => sizes[cmd]

/** Numéro de la commande équivalente de Platine ; undefined = propre à HeartGold ou pas reconnue. */
export const hgssTwin = (cmd: number): number | undefined => twins.get(cmd)
export const isNearTwin = (cmd: number): boolean => near.has(cmd)

const TWO_WAY = 0x1d1 // un mode de plus que sa jumelle

/** Tailles en plus selon la valeur du premier paramètre. */
export function hgssExtraSizes(cmd: number, first: number): string {
  if (cmd === TWO_WAY && first === 7) return '2'
  const pt = twins.get(cmd)
  return pt === undefined ? '' : extraSizes(pt, first)
}
