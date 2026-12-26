# Trying the mise setup on a Mac

For the Claude session on the Mac. Read [AGENTS.md](../AGENTS.md) and the [README](../README.md) too.
Delete this file once the Mac has moved.

## Where things stand

- This branch, `feat/mise-dotfiles` (draft PR #21), replaces the Nix and Home Manager setup with mise.
- Proven by a real install: WSL Ubuntu, in a separate test distro. On macOS only GitHub's dry run has
  passed; this is the first real install on a Mac.
- `main` still has the Nix setup, so the README's `curl ... main/bootstrap.sh` command installs Nix.
  Use this branch's `bootstrap.sh`.

## What the person decided

- Ask before applying anything to the machine, after showing the dry run.
- Never remove Nix, `/nix` or Home Manager without asking separately, once the new setup works.
- Recent versions by default, upgraded only by `mise run upgrade`. Pin only what breaks otherwise.
- Config files are links into the clone, so they stay writable.

## 1. Look, change nothing

- Is this Mac on the Nix setup now? Check `/nix`, `~/.config/home-manager`, and where `~/.zshrc`,
  `~/.config/nvim` and `~/.claude/zaid-mods` point.
- Which clone do the live configs link into? Usually `~/dotfiles`. Leave that clone on its branch:
  switching it moves folders the live links point at.
- Which of git, claude and brew come from Nix (`command -v`)? `bootstrap.sh` skips Claude Code if any
  `claude` is found, so one from Nix would disappear with Nix later.
- Are Brave, Chrome, Spotify, The Unarchiver or Alacritty already in `/Applications`? Find out what
  mise's `brew-cask` does with an app it didn't install before applying.

## 2. Dry run

Work from a second clone, so the current setup stays intact:

```sh
git clone --branch feat/mise-dotfiles https://github.com/zbouslikhin/dotfiles.git ~/dotfiles-mise
command -v mise || curl -fsSL https://mise.run | sh   # adds only ~/.local/bin/mise
cd /tmp && MISE_CONFIG_DIR=~/dotfiles-mise/home ~/.local/bin/mise bootstrap --dry-run --yes --force-dotfiles
```

Use mise's own path in the last line if it was already installed elsewhere. Show the person what it
would install, link and move, then ask.

## 3. Apply, after a yes

`~/.claude/zaid-mods` may be a read-only link into `/nix/store`. If so, move it aside first, or the
mods are skipped.

```sh
DOTFILES_DIR=~/dotfiles-mise sh ~/dotfiles-mise/bootstrap.sh
```

It may ask for the Mac's password, so the person may need to run it in their own terminal. Replaced
files go to `~/.local/state/mise/dotfiles-backups`, and an old `~/.config/mise` to
`~/.config/mise.backup-<time>`.

## 4. Check

- A new terminal: zsh starts without errors, with the prompt, completions and vi mode.
- `mise ls`, `mise bootstrap --dry-run` (nothing left to do), and no tool still coming from `/nix`
  that `home/` should provide.
- Neovim opens and `git status` in the clone stays clean, `lazy-lock.json` included.
- Alacritty uses its config and the Hack Nerd Font; zellij and herdr start; the Claude mods load.
- `mise run check` in the clone passes.

Fix problems on this branch, commit and push. Other machines use the same files, so keep Mac-only
changes in `mise.macos.toml`.

## Known gaps

- The Nix setup installed `wireguard-ui` on the Mac; this one doesn't. Ask if it's still wanted.
- SolidCraft and FreeCAD are set up only on Linux and Windows.

## Going back

Remove the `~/.config/mise` link, put the files back from the backups folder, and run the Home Manager
switch again from the old clone. Installed apps and mise's tools stay until removed.
