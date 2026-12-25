#!/bin/sh
# Set up a new machine in one command; safe to re-run.
#
#   curl -L https://raw.githubusercontent.com/zbouslikhin/dotfiles/main/bootstrap.sh | sh
#
# On Windows use bootstrap.ps1 instead; it sets up WSL and then runs this.
# Optional, used on the first run only:
#   DOTFILES_DIR     where the repo is cloned   (default: ~/dotfiles)
#   DOTFILES_BRANCH  branch to clone            (default: main)
#   DOTFILES_REPO    URL to clone from          (default: GitHub over HTTPS)
#   DOTFILES_CLAUDE_MODS, DOTFILES_STREAMDECK, DOTFILES_CHROMIUM
#                    "false" turns that part off on this machine (saved in home/config.local.toml)
set -eu

DOTFILES_DIR="${DOTFILES_DIR:-$HOME/dotfiles}"
config="$HOME/.config/mise"
export PATH="$HOME/.local/bin:$PATH"
info() { printf '\033[0;34m==> %s\033[0m\n' "$*"; }

# --- 1. SSH keys from Windows (WSL, first run only) -----------------------------
if [ -n "${WSL_DISTRO_NAME:-}" ] && [ ! -d "$HOME/.ssh" ] && [ -d /mnt/c/Windows ]; then
  win_ssh="/mnt/c/Users/$(cd /mnt/c && /mnt/c/Windows/System32/cmd.exe /c 'echo %USERNAME%' 2>/dev/null | tr -d '\r')/.ssh"
  if [ -d "$win_ssh" ]; then
    info "Copying SSH keys from $win_ssh"
    cp -R "$win_ssh" "$HOME/.ssh"
    chmod -R go= "$HOME/.ssh"
  fi
fi

# --- 2. git and mise ------------------------------------------------------------
if ! command -v git >/dev/null && command -v apt-get >/dev/null; then
  info "Installing git"
  sudo apt-get update -qq
  sudo apt-get install -y -qq git curl ca-certificates
fi
if [ ! -x "$HOME/.local/bin/mise" ]; then
  info "Installing mise"
  curl -fsSL https://mise.run | sh
fi

# --- 3. The repo ----------------------------------------------------------------
if [ -e "$DOTFILES_DIR/.git" ]; then
  git -C "$DOTFILES_DIR" pull --ff-only || info "Could not update the repo; using it as it is."
else
  git clone --branch "${DOTFILES_BRANCH:-main}" \
    "${DOTFILES_REPO:-https://github.com/zbouslikhin/dotfiles.git}" "$DOTFILES_DIR"
  # Fetch over HTTPS (works without keys), push over SSH.
  git -C "$DOTFILES_DIR" remote set-url --push origin git@github.com:zbouslikhin/dotfiles.git
fi

# --- 4. home/ becomes mise's global config --------------------------------------
if [ "$(readlink "$config" || true)" != "$DOTFILES_DIR/home" ]; then
  if [ -e "$config" ] || [ -L "$config" ]; then
    backup="$config.backup-$(date +%s)"
    info "Moving the old mise config to $backup"
    mv "$config" "$backup"
  fi
  mkdir -p "$HOME/.config"
  ln -s "$DOTFILES_DIR/home" "$config"
fi

# Settings of this machine only; not committed.
if [ "$(uname -s)" = Linux ] && [ -z "${WSL_DISTRO_NAME:-}" ] && [ ! -e "$config/miserc.local.toml" ]; then
  echo 'env = ["desktop"]' >"$config/miserc.local.toml"
fi
if [ ! -e "$config/config.local.toml" ]; then
  {
    echo '[vars]'
    [ -z "${DOTFILES_CLAUDE_MODS:-}" ] || echo "claude_mods = \"$DOTFILES_CLAUDE_MODS\""
    [ -z "${DOTFILES_STREAMDECK:-}" ] || echo "streamdeck = \"$DOTFILES_STREAMDECK\""
    [ -z "${DOTFILES_CHROMIUM:-}" ] || echo "chromium = \"$DOTFILES_CHROMIUM\""
  } >"$config/config.local.toml"
fi

# --- 5. Claude Code: Anthropic's installer, which keeps it up to date by itself --
if ! command -v claude >/dev/null; then
  info "Installing Claude Code"
  curl -fsSL https://claude.ai/install.sh | bash
fi

# --- 6. Everything declared in home/ --------------------------------------------
# Files in the way of a link are moved to ~/.local/state/mise/dotfiles-backups.
info "Applying the setup"
cd "$HOME"
mise bootstrap --yes --force-dotfiles
# Downloads are over 1 GB and not needed again.
mise cache clear

# --- 7. Claude Code add-ons that need the tools above ---------------------------
# File tree side pane (public mod). HTTPS, not the owner/repo shorthand, which clones over SSH
# when a key exists.
claude plugin marketplace add https://github.com/data-goblin/claude-code-filetree.git ||
  claude plugin marketplace update claude-code-filetree
claude plugin install filetree@claude-code-filetree
# Lets herdr show each Claude session's state (adds a hook to ~/.claude/settings.json).
mise exec -- herdr integration install claude

info "Done. Open a new terminal. After editing home/, apply it with: mise bootstrap"
