# macOS reorders PATH after .zshenv; put ours back in front.
path=("$HOME/.local/share/mise/shims" "$HOME/.local/bin" $path)
# Homebrew's commands, last, so they never replace the system's or mise's.
path+=(/opt/homebrew/bin(N) /opt/homebrew/sbin(N))
