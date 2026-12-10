// Prépare la construction officielle : lancé par GitHub Actions (vitrine PokeCore), jamais en local.
// Usage : node tools/prepare-build.mjs <version>
// Ajoute la config d'installeur, l'icône, le nom et la version (le dev garde son dossier de sauvegardes).
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const PUB = join(ROOT, 'tools', 'public')
const version = process.argv[2]
if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) throw new Error('Version attendue, ex. : node tools/prepare-build.mjs 0.1.0')

cpSync(join(PUB, 'electron-builder.yml'), join(ROOT, 'electron-builder.yml'))
mkdirSync(join(ROOT, 'build'), { recursive: true })
cpSync(join(PUB, 'icon.png'), join(ROOT, 'build/icon.png'))
cpSync(join(PUB, 'privacy.txt'), join(ROOT, 'build/privacy.txt'))

const meta = { name: 'pokecore', productName: 'PokeCore', version, description: 'PokeCore', author: 'untitl3d303', license: 'PolyForm-Strict-1.0.0', private: true }
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
writeFileSync(join(ROOT, 'package.json'), JSON.stringify({ ...meta, ...pkg, ...meta }, null, 2) + '\n')
const lock = JSON.parse(readFileSync(join(ROOT, 'package-lock.json'), 'utf8'))
lock.name = meta.name
lock.version = version
if (lock.packages?.['']) Object.assign(lock.packages[''], { name: meta.name, version, license: meta.license })
writeFileSync(join(ROOT, 'package-lock.json'), JSON.stringify(lock, null, 2) + '\n')
console.log(`Construction PokeCore ${version} prête`)
