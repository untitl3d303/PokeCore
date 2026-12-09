<p align="center">
  <img src="build/icon.png" alt="PokeCore" width="128" />
</p>

<h1 align="center">PokeCore</h1>

<p align="center"><b>The ultimate launcher for every pocket-monster trainer: your favourite handheld adventures, rebuilt for solo and co-op play with up to 8 friends, straight from the cartridge you already own.</b></p>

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
  <a href="#code-signing-policy">Code signing policy</a> ·
  <a href="LICENSE">License</a>
</p>

> [!WARNING]
> **PokeCore is in beta.** Everything you see is playable, but bugs are expected and things will change between versions. Keep a copy of your saves (`%APPDATA%\PokeCore`) and please [report what goes wrong](#reporting-a-bug): every report makes the next version better.

> [!IMPORTANT]
> **No game files are included.** You bring your own ROM, dumped from a cartridge you own. PokeCore reads it on your computer to get the maps, graphics, music and story. Nothing from it is uploaded, shared or copied anywhere.

## Why PokeCore?

- **Play the classics together**, in the same world, each with your own story, team and save.
- **Every way you like to play** in one launcher: a casual run, a co-op adventure, community challenges like Nuzlocke or Soul Link, or a shiny hunt with friends.
- **Your cartridge, your rules:** everything comes from the game you own, nothing to download from shady websites.
- **One launcher for the whole series** as it grows: more regions and generations are on the [Roadmap](ROADMAP.md).

## Supported games

| Game | Status |
| --- | --- |
| **FireRed** (French `BPRF` / English `BPRE`) | ✅ Playable (beta) |
| **Emerald** | 🛠️ In progress |
| Other GBA/NDS titles | 🔜 Planned |

## Features

### Play together
- **2 to 8 players** in the same world, each with their own story, team and save.
- **Group milestones:** the host leads the shared progress (doors, switches, events); the others can catch up with support, meet-up points, votes or auto-follow.
- **Online lobby and friends list**, peer-to-peer: no server to host, no ports to open in most cases.
- **Trades and battles** between players, with a fair-play check on every PvP team.

### Game modes
- **Classic** today. **Nuzlocke, Soul Link and co-op Shiny Hunt** are planned.

### Straight from your cartridge
- Maps, sprites, music, sound effects, texts and cutscenes are all read from **your** ROM at startup and cached locally.
- Full battle system, items, evolutions, PC storage, shops, day care.

### Comfort
- Manual saves with several slots, keyboard and gamepad remapping, themes, display and sound settings.

## Quick start

1. Download `PokeCore-Setup-x.y.z.exe` from the [latest release](https://github.com/untitl3d303/PokeCore/releases/latest).
2. Run it. On a brand-new version Windows may show **"Windows protected your PC"** (SmartScreen) until enough people have downloaded it: click **More info** then **Run anyway**. See [Is it safe?](#is-it-safe) and the [code signing policy](#code-signing-policy).

   **macOS:** download `PokeCore-x.y.z-mac-arm64.dmg` (Apple Silicon, M1 and later) or `PokeCore-x.y.z-mac-x64.dmg` (Intel Mac), open it and drag PokeCore into Applications. The app is not signed by Apple: the first time, **right-click PokeCore → Open**, or go to **System Settings → Privacy & Security → Open Anyway**. On Mac, updates open the download page instead of installing silently.
3. Start PokeCore, click **Ajouter une ROM** (*Add a ROM*) and choose your `.gba` file.
4. Create a game, or join a friend's lobby.

> [!NOTE]
> The in-game interface is currently in French. An English version is planned.

## Is it safe?

Yes. PokeCore is free, open source ([GPL-3.0](LICENSE)), and built so you don't have to take our word for it:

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

- **"Windows protected your PC" on install.** Can happen on a brand-new version: **More info → Run anyway**. See [Is it safe?](#is-it-safe)
- **"Game not supported" when importing.** Only FireRed (`BPRF` / `BPRE`) works for now. Hacked or patched ROMs are not supported for now.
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

## Code signing policy

Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org).

- Committers and reviewers: [untitl3d303](https://github.com/untitl3d303)
- Approvers: [untitl3d303](https://github.com/untitl3d303)

Only installers built by this repository's [release workflow](.github/workflows/release.yml) from the tagged source are signed, and each release is approved by hand. See also the [privacy](#privacy) section.

## License

PokeCore is **free and open source** under the [GNU General Public License v3.0](LICENSE): you may use, study, share and modify it, as long as what you distribute stays under the same license with its source code.

The **PokeCore name and logo are not covered by the license** (see [NOTICE](NOTICE)): a modified version must use another name and logo.

PokeCore is an unofficial fan project. It is not affiliated with, endorsed or sponsored by Nintendo, Creatures Inc. or Game Freak. All trademarks belong to their respective owners.
