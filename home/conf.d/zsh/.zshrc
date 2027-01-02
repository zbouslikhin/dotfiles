# Tools on PATH first; everything below needs them.
eval "$("$HOME/.local/bin/mise" activate zsh)"

# Start herdr in a terminal, except on macOS, which has Rex. Not inside herdr (it sets HERDR_ENV=1) or
# Rex (REX_BLOCK), nor for `zsh -c`. Detaching or quitting leaves this shell.
if [[ "$OSTYPE" != darwin* && -z "$HERDR_ENV$REX_BLOCK$ZSH_EXECUTION_STRING" && -o interactive && -t 0 ]]; then
  herdr
fi

typeset -U path cdpath fpath manpath
zsh_plugins="$HOME/.local/share/zsh"

source "$zsh_plugins/zsh-autosuggestions/zsh-autosuggestions.zsh"
ZSH_AUTOSUGGEST_STRATEGY=(history)

ZSH="$zsh_plugins/oh-my-zsh"
ZSH_CACHE_DIR="$HOME/.cache/oh-my-zsh"
zstyle ':omz:update' mode disabled # its version is pinned in mise.unix.toml
plugins=(sudo)
source "$ZSH/oh-my-zsh.sh"

eval "$(zoxide init zsh)"

source "$zsh_plugins/fzf-tab/fzf-tab.plugin.zsh"
source "$zsh_plugins/zsh-history-substring-search/zsh-history-substring-search.plugin.zsh"
source "$zsh_plugins/zsh-syntax-highlighting/zsh-syntax-highlighting.plugin.zsh"
unset zsh_plugins

# History; after oh-my-zsh, which sets its own.
HISTFILE="$HOME/.zsh_history"
HISTSIZE=10000
SAVEHIST=10000
setopt HIST_FCNTL_LOCK HIST_IGNORE_DUPS HIST_IGNORE_SPACE SHARE_HISTORY
setopt NO_APPEND_HISTORY NO_EXTENDED_HISTORY NO_HIST_EXPIRE_DUPS_FIRST
setopt NO_HIST_FIND_NO_DUPS NO_HIST_IGNORE_ALL_DUPS NO_HIST_SAVE_NO_DUPS

if [[ $options[zle] = on ]]; then
  source <(fzf --zsh)
fi

source "$HOME/.local/share/zsh/zsh-vi-mode/zsh-vi-mode.plugin.zsh"

# yazi, leaving the shell in the folder it was closed in.
function y() {
  local tmp="$(mktemp -t yazi-cwd.XXXXXX)" cwd
  yazi "$@" --cwd-file="$tmp"
  IFS= read -r -d $'\0' cwd < "$tmp"
  [ -n "$cwd" ] && [ "$cwd" != "$PWD" ] && builtin cd -- "$cwd"
  rm -f -- "$tmp"
}

if [[ $TERM != "dumb" ]]; then
  eval "$(starship init zsh)"
fi
source <(carapace _carapace zsh)

alias ff=fzf
# Sizes and dates stay in the background, and README and the like look like any file.
export EZA_COLORS='da=90:sn=90:sb=90:xx=90:bu=0'
alias ls='eza --long --no-permissions --no-user --group-directories-first --classify --time-style=relative'
alias la='eza -a'
alias ll='eza -l'
alias lla='eza -la'
alias lsa='ls --all'
alias lt='eza --tree'
