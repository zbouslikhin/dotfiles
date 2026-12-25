# macOS reorders PATH after .zshenv; put ours back in front.
path=("$HOME/.local/share/mise/shims" "$HOME/.local/bin" $path)
