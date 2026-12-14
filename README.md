<p align="center">
  <img src="build/icon.png" alt="PokeCore" width="128" />
</p>

<h1 align="center">PokeCore</h1>

<p align="center"><b>The GBA pocket-monster adventures, rebuilt for solo and online co-op with up to 8 players, using the graphics, music and story of the cartridge you own.</b></p>

<p align="center">
  <img src="https://img.shields.io/badge/status-beta-orange" alt="Status: beta" />
  <a href="https://github.com/untitl3d303/PokeCore/releases/latest"><img src="https://img.shields.io/github/v/release/untitl3d303/PokeCore?label=latest&color=e3350d&include_prereleases" alt="Latest release" /></a>
  <a href="https://github.com/untitl3d303/PokeCore/releases"><img src="https://img.shields.io/github/downloads/untitl3d303/PokeCore/total?label=downloads&color=e3350d" alt="Downloads" /></a>
  <img src="https://img.shields.io/badge/platform-Windows%2010%2F11%20%7C%20macOS-0078d4" alt="Platform: Windows 10/11 and macOS" />
  <a href="https://github.com/untitl3d303/PokeCore/issues"><img src="https://img.shields.io/github/issues/untitl3d303/PokeCore?label=open%20issues" alt="Open issues" /></a>
</p>

<p align="center">
  <a href="https://github.com/untitl3d303/PokeCore/releases/latest"><img src="https://img.shields.io/badge/Download-Windows-0078d4?style=for-the-badge&logo=windows" alt="Download for Windows" /></a>
  <a href="https://github.com/untitl3d303/PokeCore/releases/latest"><img src="https://img.shields.io/badge/Download-macOS-555555?style=for-the-badge&logo=apple" alt="Download for macOS" /></a>
  <a href="https://discord.gg/unPPp32UUZ"><img src="https://img.shields.io/badge/Join-Discord-5865F2?style=for-the-badge&logo=discord&logoColor=white" alt="Join the Discord" /></a>
</p>

<p align="center">
  <b><a href="https://github.com/untitl3d303/PokeCore/releases">Releases</a></b> ·
  <a href="ROADMAP.md">Roadmap</a> ·
  <a href="https://github.com/untitl3d303/PokeCore/issues/new/choose">Report a bug</a> ·
  <a href="https://discord.gg/unPPp32UUZ">Discord</a> ·
  <a href="#is-it-safe">Is it safe?</a> ·
  <a href="CONTRIBUTING.md">Contributing</a> ·
  <a href="LICENSE">License</a>
</p>

> [!WARNING]
> PokeCore is in beta. Everything described here is playable, but expect bugs and changes between versions. Keep a copy of your saves (`%APPDATA%\PokeCore`) and [report what goes wrong](#reporting-a-bug).

> [!IMPORTANT]
> No game files are included. You bring your own ROM, dumped from a cartridge you own. PokeCore reads it on your computer and never uploads, shares or copies it.

## Screenshots

<p align="center">
  <a href=".github/screenshots/lobby-settings.png"><img src=".github/screenshots/lobby-settings.png" alt="Co-op lobby: mode, difficulty, shiny rate and level cap" width="49%" /></a>
  <a href=".github/screenshots/lobby-nuzlocke.png"><img src=".github/screenshots/lobby-nuzlocke.png" alt="Co-op lobby: Nuzlocke and Soul Link rules" width="49%" /></a>
  <a href=".github/screenshots/lobby-randomizer.png"><img src=".github/screenshots/lobby-randomizer.png" alt="Co-op lobby: randomizer options" width="49%" /></a>
  <a href=".github/screenshots/lobby-players.png"><img src=".github/screenshots/lobby-players.png" alt="Co-op lobby: players and friend invites" width="49%" /></a>
</p>

<p align="center"><sub>Only the launcher is shown here. Everything you see in game (maps, monsters, battles, music) is read from your own ROM, and I don't have the rights to publish those images.</sub></p>

## Not an emulator

An emulator runs the original game code. PokeCore doesn't. It has its own game engine, written from scratch, and only reads data out of your ROM: maps, tiles, sprites, animations, music, sound effects, texts and the event scripts that drive the story. That data is decoded once, cached on your computer, and played back by PokeCore.

Because the engine is PokeCore's own, it can do things the cartridge never could: several players walking the same map, each with their own save, rule sets chosen before the run starts, a randomized world, a shiny rate you pick yourself.

## Supported games

| Game | Codes | Status |
| --- | --- | --- |
| FireRed | `BPRF` (French), `BPRE` (English) | Playable (beta) |
| LeafGreen | `BPGF` (French), `BPGE` (English) | Playable (beta) |
| Emerald | `BPEF` (French), `BPEE` (English) | In progress |
| Other GBA and NDS titles | | Planned |

LeafGreen runs on the same engine as FireRed. Only the data changes (wild encounters, version exclusives, in-game trades), and PokeCore reads it from the ROM like everything else.

PokeCore finds the data it needs by recognizing its structure in the ROM, not by jumping to hard-coded addresses. A new language or version of a supported game usually works without any change, and adding a new game mostly means teaching the readers the few structures that differ. That is how LeafGreen came almost for free after FireRed, and it is the path for Emerald and the games after it.

## Co-op

- 2 to 8 players in the same world, each with their own story, team and save.
- The host leads the shared progress: doors, switches, story events. Players who fall behind can catch up through support, meet-up points, votes or auto-follow, so nobody gets stuck waiting.
- Online lobby and friends list. Connections are peer-to-peer, so there is no server to host and usually no port to open.
- Trades between players, with trade evolutions.
- Optional teams of two, and optional PvP battles that start when two players see each other. Every PvP team goes through a fair-play check.
- Rules are fixed when the run starts and apply to everyone who joins later. They can still be changed in game by a vote.

## Game modes

- Classic: the normal adventure.
- Nuzlocke, solo or with friends. One catch per area, a fainted monster is gone for good, and each rule can be switched on or off: dupes clause, shiny clause, level caps, no healing items, no Master Ball, no Centers, a limit on Balls you can buy, and more.
- Soul Link: a two-player Nuzlocke. Your catches are linked to your partner's, and when one of a pair faints, the other one dies too.
- Permadeath on its own, without the other Nuzlocke rules.
- Level caps tied to your badge count, either your own badges or those of the player furthest behind.
- Four difficulty levels (Normal, Hard, Hardcore, Impossible). Higher levels raise trainer levels and give them a smarter AI.
- Co-op Shiny Hunt is planned.

## Randomizer

The randomizer reshuffles the world from a single seed: the same seed always gives the same world, so friends can race the same run. You choose what changes:

- starters (keep them, pick your own, random, or random with two evolutions)
- wild encounters (per slot, per area or across the whole game, optionally keeping similar strength)
- trainer teams, including type-themed teams for gym leaders and bosses
- gift and legendary encounters
- in-game trades
- items on the ground, shop stock and prices, Pickup items

In co-op, everyone can share one seed, or each player can get their own draw.

## Shiny rate

The original game gives a 1 in 8,192 chance. You can set it per run, with presets down to 1 in 128. The shiny clause in Nuzlocke lets you catch a shiny even when the area is already used.

## Everything else

- Full battle system with items, held items, evolutions, TMs and move tutors.
- PC storage, shops, day care, Safari Zone.
- Manual saves with several slots, keyboard and gamepad remapping, themes, display and sound settings.

## Quick start

1. Download `PokeCore-Setup-x.y.z.exe` from the [latest release](https://github.com/untitl3d303/PokeCore/releases/latest).
2. Run it. On a brand-new version Windows may show **"Windows protected your PC"** (SmartScreen) until enough people have downloaded it: click **More info** then **Run anyway**. See [Is it safe?](#is-it-safe).

   **macOS:** download `PokeCore-x.y.z-mac-arm64.dmg` (Apple Silicon, M1 and later) or `PokeCore-x.y.z-mac-x64.dmg` (Intel Mac), open it and drag PokeCore into Applications. The app is not signed by Apple: the first time, **right-click PokeCore → Open**, or go to **System Settings → Privacy & Security → Open Anyway**. On Mac, updates open the download page instead of installing silently.
3. Start PokeCore, click **Ajouter une ROM** (*Add a ROM*) and choose your `.gba` file.
4. Create a game, or join a friend's lobby.

> [!NOTE]
> The in-game interface is currently in French. An English version is planned.

## Is it safe?

Yes. PokeCore is free, its code is public ([source-available](#license)), and it is built so you don't have to take our word for it:

0. **Read the code.** Everything that goes into the installer is in this repository.
1. **Built by GitHub, not on a personal PC.** Every official installer is built on GitHub's own servers by the workflow you can read in [`.github/workflows/release.yml`](.github/workflows/release.yml); each run is listed in the *Actions* tab.
2. **Signed proof of origin.** Every official file carries a GitHub attestation. To check one:
   ```
   gh attestation verify PokeCore-Setup-x.y.z.exe -R untitl3d303/PokeCore
   ```
3. **Fingerprint.** Each release has a `SHA256.txt`. Compare it with `Get-FileHash PokeCore-Setup-x.y.z.exe` in PowerShell. Anything that doesn't match did not come from here.
4. **Scan it yourself.** Upload the installer to [virustotal.com](https://www.virustotal.com) (releases include a scan link when available).
5. **Only download from this page.** PokeCore is never sold, and there is no other official download.

**What PokeCore does on your computer:**

| It does | It never does |
| --- | --- |
| Read the ROM file you pick | Read your other files or folders |
| Write saves, settings and a cache in `%APPDATA%\PokeCore` | Install anything else, add toolbars or run at startup |
| Ask GitHub if a new version exists (you choose when to install; can be turned off) | Collect personal data, ads or analytics |
| Connect directly to the friends you play with (peer-to-peer) | Upload your ROM or your saves |

## Updating

PokeCore **updates itself**.

1. Each time you open it, PokeCore checks the [latest release](https://github.com/untitl3d303/PokeCore/releases/latest). If a newer version exists, a banner appears at the top of the launcher.
2. Click **Mettre à jour** (*Update*). The installer is downloaded, its SHA-256 fingerprint is checked against the release's `SHA256.txt` (a corrupted or tampered file is refused), then PokeCore closes, installs the new version and restarts on its own.
3. **Your saves, settings and imported ROM are kept**: they live in `%APPDATA%\PokeCore`, not in the install folder.
4. The first launch after an update may take a few extra seconds while the game data is re-read from your ROM.

Nothing is installed without your click, and the check never runs during a game. You can turn the check off in **⚙ → Réseau** (*Settings → Network*).

> [!TIP]
> Playing online? Everyone in the lobby should be on the **same version**.

## Where your files are

| What | Where |
| --- | --- |
| Saves, settings, friends | `%APPDATA%\PokeCore` |
| Data read from your ROM (cache) | `%APPDATA%\PokeCore\pokecoop-cache` |
| Log of the last session | `%APPDATA%\PokeCore\logs\pokecore.log` |
| Log of the session before | `%APPDATA%\PokeCore\logs\pokecore-prev.log` |

Paste `%APPDATA%\PokeCore` into the File Explorer address bar to open it.

## Reporting a bug

1. In PokeCore, open **⚙ → Sauvegarde → Ouvrir le dossier du journal** (*Settings → Save → Open log folder*).
2. [Open a bug report](https://github.com/untitl3d303/PokeCore/issues/new?template=bug_report.yml) and **drag `pokecore.log` into it** (if the game crashed and you restarted it, attach `pokecore-prev.log` too).
3. Describe what you did, what you expected and what happened. A screenshot helps a lot.

Questions, ideas, or looking for people to play with? Join the [Discord](https://discord.gg/unPPp32UUZ).

Your Windows user name and personal folder are already masked in the log. It never contains anything from your ROM.

## Common problems

- **"Windows protected your PC" on install.** The installer is not code-signed yet: **More info → Run anyway**. See [Is it safe?](#is-it-safe)
- **"Game not supported" when importing.** FireRed (`BPRF` / `BPRE`) and LeafGreen (`BPGF` / `BPGE`) are playable; Emerald is still in progress. Hacked or patched ROMs are not supported.
- **Can't connect to a friend.** Check you are both on the same version, then try again from the lobby. Some strict company or school networks block peer-to-peer connections.
- **A PvP battle says "team not certified".** One of the teams has stats or moves that can't exist in a normal game (edited save, cheat tool). The battle can still be played for fun, but nothing is at stake.
- **Something looks wrong after an update.** Close PokeCore and delete the `%APPDATA%\PokeCore\pokecoop-cache` folder; it is rebuilt from your ROM on the next launch. Your saves are not in it.

## Privacy

This program will not transfer any information to other networked systems unless specifically requested by the user or the person installing or operating it, except for these two things, both shown during installation and both switchable off in **⚙ → Réseau** (*Settings → Network*):

1. **Update check:** on launch, PokeCore asks GitHub (`api.github.com`) whether a newer release exists. No personal data is sent.
2. **Matchmaking:** PokeCore connects to the public PeerJS server so friends can find you. Only your online name goes through it, never your ROM or your saves. You can also set your own server there.

When you play with friends, your game talks directly to theirs (position, team, lobby messages). Your ROM, saves and settings stay on your computer.

## Contributing

Ideas, fixes and translations are welcome: read [CONTRIBUTING.md](CONTRIBUTING.md), then open a pull request. Every change is reviewed and approved by the maintainer before it is merged.

## License

PokeCore is free to play and its code is public, so anyone can read it and suggest changes. It is not open source: it is licensed under the [PolyForm Strict License 1.0.0](LICENSE).

You can read the code, download and play the game for noncommercial use, and fork this repository on GitHub to open a pull request here (see [CONTRIBUTING.md](CONTRIBUTING.md)). You can't redistribute PokeCore, publish a modified version, or reuse its code in another project.

Versions up to 0.4.1 were published under the GPL-3.0; later versions are only under the PolyForm Strict License. The PokeCore name and logo are not licensed to anyone (see [NOTICE](NOTICE)).

PokeCore is an unofficial fan project. It is not affiliated with, endorsed or sponsored by Nintendo, Creatures Inc. or Game Freak. All trademarks belong to their respective owners.
