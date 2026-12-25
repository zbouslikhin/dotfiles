# Working on this repo

Dotfiles for WSL, Windows, macOS and Ubuntu, applied by [mise](https://mise.jdx.dev). `home/` is
linked to `~/.config/mise`, so it is mise's global config on every machine.

- `home/config.toml`: common tools, and the per-machine switches in `[vars]`.
- `home/conf.d/<module>/`: one program or topic each. `mise.toml` loads everywhere; `mise.unix.toml`,
  `mise.linux.toml`, `mise.macos.toml`, `mise.windows.toml`, `mise.wsl.toml` and `mise.desktop.toml`
  (Ubuntu with a screen) only there. The program's own config files sit next to them.
- `home/lib/`: code shared by the setup scripts.

## Rules

- Declare first: `[tools]`, `[bootstrap.packages]`, `[bootstrap.repos]`, `[dotfiles]`. Write a script
  only for what mise can't express: `setup.ts` in the module, run by a `setup:<module>` task.
- Scripts are strict TypeScript for Bun, with no npm packages at run time, and safe to run again.
- Config files are links into this clone: editing them changes the machine at once. Use
  `mode = "copy"` only where a program can't use a link.
- This repo is public. No secrets, and no machine-specific paths; those go in `*.local.toml`.
- Pin a version only when something breaks without it, and say what in a comment.

## Commands

- `mise run check`: every check. Run it before you say a change is done.
- `mise run fix`: format and safe lint fixes.
- `mise bootstrap --dry-run`: what a change would do to this machine.
- `mise bootstrap`: apply it. It changes the real machine, so ask the person first.

The schema catches wrong keys and types, not misspelled package names; the dry run or
`mise ls-remote <tool>` does.

`config/home-manager` is the old Nix setup, kept until the move is finished. Don't extend it.
