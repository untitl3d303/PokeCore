// Taille des paramètres de chaque commande de script de la 4e génération (1 = u8, 2 = u16, 4 = u32), vérifiée en lisant
// tous les scripts de la ROM jusqu'au bout (gen4Scripts.test.ts). Clé = tailles dans l'ordre, valeur = numéros en hexadécimal.
const SIZES: Record<string, string> = {
  '2': '13-14 1e-20 22-25 2d-2e 3b 3e 49-4b 4e 50-51 53 55 57 59-5a 62-65 78-7a a4 b3 b6 b8 ba bf-c1 c5 c7 ca-cb de e4 e9-ea ec-ee f4-f5 f8-f9 fb 102-109 10c-10f 111 115 119 11c 11e-121 125 128 12c-12d 130 132-133 135 137-139 13c 140-141 144-145 147-14a 14c-14d 152 156-157 159 15c-15e 160 163 166 16e 177 179 17d-184 18f-190 193 196-197 19a 19c-19d 19f 1a3 1a5 1ad 1b0-1b2 1b4-1b6 1bd-1bf 1c2 1c6-1c7 1d5 1d7-1d8 1df-1e0 1e4-1e5 1e8-1e9 1ed 1ef-1f1 1f9 200-201 207 20a 214 216 218-21a 21d 221 223 225 227-229 22f 234-236 239 23b 23e 246-247 24a 24e 252-254 25a 25d 260 263-264 267-268 26b-26e 271 275 277 27e-27f 282 284 286-288 28a 28c 28e-290 293 297-299 29f 2a2-2a4 2a8 2ab 2af 2b7-2b8 2ba 2bc 2be 2c0 2c7 2d1 2d5 2d7 2dc 2df 2e8 2eb 2f7 2f9-2fa 2fc 307 30a 30d-30e 311-315 31a-31b 31d 321 323 325-328 32a-32b 333 336',
  '': '0-2 15 1b 30-35 39 3c 3f 43 47 4d 4f 52 5b-5d 5f-61 67-68 6e 73-74 76-77 81-82 9c-a3 a5 a9-aa ac-b1 b4-b5 bd c3-c4 c6 cc eb ef-f0 f6-f7 100-101 112-114 116-118 122 126-127 129-12b 131 136 13a-13b 13d-13e 142 14b 14e-151 153-154 158 15a 15f 161-162 164-165 167 16d 16f-174 185 18d-18e 191-192 1a0 1a6-1a9 1ac 1b3 1c5 1cc 1ce 1da 1dc 1ea-1ec 1f2-1f3 1f8 204-206 209 20b-20c 20e 215 21b 21e 220 222 22a-22c 23f-242 250 255 257-259 25b-25c 25e-25f 265-266 26f 27a-27b 28d 295-296 2a5 2ac 2b0-2b2 2b4 2b9 2bb 2bf 2c1-2c2 2c6 2c9-2ca 2cd-2ce 2d6 2e2-2e3 2ed 2f0 2f2 2f8 2fb 300 309 30b-30c 310 316 31f-320 322 32d-32e 330-332 338-339',
  '22': '3 11-12 21 26-2a 4c 54 66 69 6d 72 75 7f-80 93-95 97 9a-9b a7-a8 b2 b7 b9 bb e3 e5-e6 fc-ff 10a-10b 11a 124 12e-12f 134 13f 143 146 155 15b 17a 188-189 18c 195 198-199 19b 19e 1a4 1aa-1ab 1ae 1b7-1bb 1c0-1c1 1c8-1c9 1d2 1d6 1d9 1db 1e2-1e3 1ee 1f4 1f6-1f7 1fa-1fb 208 20f-210 212-213 217 21f 224 22e 231 233 238 23c 245 256 262 276 278-279 27c-27d 283 285 291 29a 29c-29e 2a7 2a9 2ad-2ae 2bd 2c5 2cb 2cf-2d0 2dd 2e0-2e1 2e7 2ea 2f1 2fe-2ff 303 305-306 308 30f 318-319 31c 31e 32f 334 337',
  '222': '46 6a-6b 7b-7e 83-92 98-99 a6 c2 e7-e8 186 18a-18b 1af 1c3-1c4 1ca 1d3-1d4 1dd 1e1 1e6 1f5 230 23a 243 248 26a 281 2a0-2a1 2a6 2b5 2c8 2cc 2d2-2d4 2d9-2db 2e4-2e6 2e9 2f6 301 317',
  '1': '2b-2c 2f 38 48 58 ab c8-c9 cd-cf d9 db-dd 169-16c 175-176 178 1cf-1d1 1fe 202 211 21c 226 24b-24d 272 2c3-2c4 2d8 33a-33b 342 346',
  '12': '37 3a d0-d8 df-e2 123 17c 1a1-1a2 20d 22d 232 251 261 273 28b 292 2b3 2ef 2f3 2fd 33c-340 343-345',
  '2222': '96 bc f2-f3 fa 110 194 1bc 1de 1fc-1fd 237 244 24f 29b 2ee 2f4 304 329 32c',
  '22222': 'be 11b 187 1cd 203 249 269 2aa 2de 302',
  '11': '4 9 b-c 42 56 294 347',
  '14': '5-6 d 17-19 1c-1d',
  '4': '16 1a 6f-70 f1',
  '24': '5e 71 274 335',
  '41': '7-8 e-f',
  '11112': '40-41 44-45',
  '21': '6c 270 2b6',
  '1122': '36 11d 2ec',
  '1221': 'da 1ff 341',
  '44': 'a 10',
  '122': '17b 1cb',
  '1211': '280',
  '1411': '2f5',
  '2221': '1e7',
  '11222': '23d',
  '22221': '168',
  '111111': '3d',
  '111122': '324',
  '2222222': '289',
}

export const COMMAND_COUNT = 840

const TABLE: (string | undefined)[] = []
for (const [sizes, list] of Object.entries(SIZES))
  for (const part of list.split(' ')) {
    const [a, b = a] = part.split('-').map((h) => parseInt(h, 16))
    for (let n = a; n <= b; n++) TABLE[n] = sizes
  }

// Commandes à paramètres variables : tailles en plus selon la valeur du premier paramètre.
const EXTRA: Record<number, (first: number) => string> = {
  0x1cf: (f) => (f === 2 ? '2' : ''),
  0x1d0: (f) => (f === 2 ? '2' : ''),
  0x1d1: (f) => (f === 2 ? '2' : ''),
  0x21d: (f) => (f < 4 ? '22' : f < 6 ? '2' : ''),
  0x235: (f) => (f === 0 || f === 6 ? '2' : f === 1 || f === 3 || f === 5 ? '222' : f === 4 ? '22' : ''),
  0x23e: (f) => (f >= 1 && f <= 3 ? '2' : f === 5 || f === 6 ? '22' : '')
}

/** Tailles des paramètres d'une commande (undefined = commande inconnue). */
export function paramSizes(cmd: number): string | undefined {
  return TABLE[cmd]
}

/** Paramètres en plus d'une commande variable, selon son premier paramètre. */
export function extraSizes(cmd: number, first: number): string {
  return EXTRA[cmd]?.(first) ?? ''
}
