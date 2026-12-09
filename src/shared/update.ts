// Mise à jour automatique : parties pures (comparaison de versions, choix du fichier, empreinte).
export const UPDATE_REPO = 'untitl3d303/PokeCore'

export type UpdateInfo = { version: string; notes: string; page: string }
export type UpdateState =
  | { kind: 'none' }
  | { kind: 'available'; info: UpdateInfo }
  | { kind: 'downloading'; info: UpdateInfo; percent: number }
  | { kind: 'error'; message: string }

// 'v1.2.10' > '1.2.9' ; tout ce qui n'est pas x.y.z compte comme 0.
export function compareVersions(a: string, b: string): number {
  const p = (v: string): number[] => v.replace(/^v/i, '').split(/[.-]/).slice(0, 3).map((n) => parseInt(n, 10) || 0)
  const x = p(a)
  const y = p(b)
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0)
  return 0
}

type Asset = { name: string; browser_download_url: string }
export type Release = { tag_name: string; body?: string | null; html_url: string; draft?: boolean; prerelease?: boolean; assets: Asset[] }

export function pickAssets(r: Release): { exe: Asset; sums: Asset } | null {
  const exe = r.assets.find((a) => /^PokeCore-Setup-.*\.exe$/i.test(a.name))
  const sums = r.assets.find((a) => a.name.toUpperCase() === 'SHA256.TXT')
  return exe && sums ? { exe, sums } : null
}

// Ligne « EMPREINTE  nom.exe » du fichier SHA256.txt de la Release (tolère BOM et UTF-16).
export function shaFor(text: string, file: string): string | null {
  const clean = text.replace(/\0/g, '').replace(/^﻿/, '')
  for (const line of clean.split(/\r?\n/)) {
    const m = /^([0-9a-f]{64})\s+\*?(.+?)\s*$/i.exec(line.trim())
    if (m && m[2].toLowerCase() === file.toLowerCase()) return m[1].toLowerCase()
  }
  return null
}
