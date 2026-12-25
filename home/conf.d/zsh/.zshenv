# Read by every zsh, scripts included: mise's tools and ~/.local/bin on PATH.
typeset -U path PATH
path=("$HOME/.local/share/mise/shims" "$HOME/.local/bin" $path)
