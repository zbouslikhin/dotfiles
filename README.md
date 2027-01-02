# dotfiles

One [mise](https://mise.jdx.dev) setup for Windows, WSL, macOS and Ubuntu, used in place from the clone.

## New machine

One command; both are safe to re-run.

**Windows** (PowerShell, no admin needed):
```powershell
irm https://raw.githubusercontent.com/zbouslikhin/dotfiles/main/bootstrap.ps1 | iex
```
It installs or updates WSL (approve one admin prompt), installs Ubuntu, creates your Linux user
(Linux asks for its password, only if the user doesn't exist yet), turns on systemd, then runs the
Linux bootstrap inside it. Ubuntu uses public DNS (1.1.1.1), not the DNS Windows relays, which can
stop answering; internal names on a VPN or company network will not resolve in WSL. If WSL needs a
Windows restart, restart and run it again.

It then sets up Windows itself from a second clone, `%USERPROFILE%\dotfiles`: apps, PowerShell 7,
Terminal, Neovim and VS Code. Turn on Developer Mode first (Settings, search "developer"), or single
files such as the PowerShell profile are copied instead of linked. To set up only WSL, run
`$env:DOTFILES_WINDOWS = 'false'` before it; to set up only Windows, `$env:DOTFILES_WSL = 'false'`.

**macOS / Linux:**
```bash
curl -L https://raw.githubusercontent.com/zbouslikhin/dotfiles/main/bootstrap.sh | sh
```
It installs mise, copies your Windows SSH keys (WSL, if `~/.ssh` doesn't exist yet),
clones the repo, links `home/` to `~/.config/mise`, applies it and makes zsh your login shell. Files
in the way of a link are moved to `~/.local/state/mise/dotfiles-backups`. The options are at the top of
`bootstrap.sh`.

## Everyday use

| To | Do |
| --- | --- |
| Change a config (zsh, Neovim, herdr, Rex...) | Edit it; the change is live, and shows in `git diff` |
| Add a tool or package | Add it to `home/`, then `mise bootstrap` |
| See what a change would do | `mise bootstrap --dry-run` |
| Upgrade everything not pinned | `mise run upgrade` |
| Check for mistakes | `mise run check` in the clone; `mise run fix` formats |
| Run the checks before every commit | `mise run hooks`, once per clone |

`home/conf.d` has one folder per program; [AGENTS.md](AGENTS.md) explains the layout. Settings for one
machine only go in `home/config.local.toml`, which is not committed.

Two profiles are off by default. To turn one on, list it in `home/miserc.local.toml`, for example
`env = ["work"]` (keep `"desktop"` in the list on desktop Ubuntu), then run `mise bootstrap`:

- `work`: AWS CLI, Ansible, Packer, Terraform and QEMU.
- `personal`: games, chat and hobby apps, on Windows. It also copies the presets in `home/conf.d/personal/presets`
  to Equalizer APO, installs the [Stream Deck plugin](#stream-deck), and lists the apps WinGet can't install,
  with where to get them.

On Windows, both also add Firefox, VLC, WinRAR, Lightshot, and Visual Studio 2022 and its Build Tools
(add C++ in the Visual Studio Installer).

The Claude Code mods are the private `zaid-mods` repo, cloned over SSH to `~/.claude/zaid-mods` and
pulled to its latest `main` on every run. Without access to it, set `claude_mods = "false"` under
`[vars]` in `home/config.local.toml`.

## Languages

mise manages language versions too, and reads asdf's `.tool-versions` files. Node LTS is the default
everywhere (`home/config.toml`); the default Python comes from uv (`home/conf.d/python`). In a
project, pin a version with `mise use node@22` (or `python@3.13`, `go@latest`, `rust@stable`...),
which writes `mise.toml`.

## Browser extensions

`mise bootstrap` adds Bitwarden and Tabs to Obsidian to Helium, the main browser, on macOS and Windows.
Restart Helium, then approve each once per profile. The list is in `home/conf.d/browser-extensions/setup.ts`.

Brave gets no setup. On Windows it reads the same registry keys, so it lists both too, turned off.

Tabs to Obsidian's source is in `home/conf.d/chromium/extensions`. After a change, raise `version` in its
`manifest.json`, run `mise bootstrap` and restart Helium. Its signing key is made on each machine, in
`~/.local/share/tabs-to-obsidian`; keep it, or the extension comes back as a new one.

## Obsidian

On macOS, Windows and desktop Ubuntu, `mise bootstrap` adds the Local REST API plugin, which is also an MCP
server, to every vault Obsidian has opened. Restart Obsidian after. On a new machine, open a vault first, then
run `mise run setup:obsidian`. A vault that has the plugin is left alone; Obsidian updates it.

## Stream Deck

With the `personal` profile on Windows, `mise bootstrap` installs Agent Deck, a Stream Deck plugin from the
private [streamdeck-workflow](https://github.com/zbouslikhin/streamdeck-workflow) repo: one key per coding agent
running in herdr, and a second page to switch Equalizer APO's preset. It goes to
`%APPDATA%\Elgato\StreamDeck\Plugins`, and Stream Deck is restarted when the plugin changed. It's skipped if Stream
Deck isn't installed, if Windows has no SSH access to the repo, or if a development link is in its place.

The presets are in `home/conf.d/personal/presets`. The one you chose stays on after a run. A `.txt` file you add to
Equalizer APO's own `config\presets` folder shows up too; there is room for five.
