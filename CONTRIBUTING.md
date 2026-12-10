# Contributing to PokeCore

Thanks for helping! PokeCore is **source-available**: the code is public so you can read it and suggest changes, but it is not open source ([PolyForm Strict 1.0.0](LICENSE), see [NOTICE](NOTICE)). You may fork this repository on GitHub **only to prepare a pull request** to it, not to publish or reuse the code elsewhere. Every change goes through a pull request and is reviewed and approved by the maintainer before it is merged.

## Before you start

- For anything bigger than a small fix, [open an issue](https://github.com/untitl3d303/PokeCore/issues/new/choose) or ask on [Discord](https://discord.gg/unPPp32UUZ) first, so we can agree on the idea.
- **Never add game data** (ROMs, saves, sprites, music, text dumps) to the repository. PokeCore reads everything from the player's own ROM, at runtime, by looking at its structure. No hard-coded addresses.
- **Never write the game's trademarked name in the code.** Texts use tokens filled from the player's ROM: `{#Mon}`, `{#MON}`, `{#Dex}`, `{#DEX}`, `{#Ball}`, `{#BALL}` (see `src/shared/lang/words.ts`).
- Texts shown to players are written in French and English: `tr('Bonjour', 'Hello')`.

## Build and check

Requirements: [Node.js](https://nodejs.org) 24 and a supported `.gba` ROM that you own.

```
npm ci
npm run typecheck
npm run dev
```

`npm run dev` opens the launcher with hot reload. Your pull request must pass `npm run typecheck` and `npm run build`.

## Pull requests

- One topic per pull request, with a short description of what changes for the player and how you tested it.
- Keep the existing style (TypeScript strict, small modules, comments in French or English).
- The **PokeCore name and logo** are not covered by the license (see [NOTICE](NOTICE)).

## Contribution terms

By opening a pull request, you confirm that you wrote the contribution (or have the right to submit it), and you grant untitl3d303 a perpetual, worldwide, non-exclusive, royalty-free, irrevocable license to use, copy, modify, distribute and sublicense your contribution, under any license, as part of PokeCore or otherwise. You keep the copyright on your own work.
