# Set up a Windows machine in one command; safe to re-run. In PowerShell (no admin needed):
#
#   irm https://raw.githubusercontent.com/zbouslikhin/dotfiles/main/bootstrap.ps1 | iex
#
# Installs or updates WSL (one admin prompt), installs Ubuntu, creates your Linux user
# (Linux asks for its password), turns on systemd, then runs bootstrap.sh inside it.
# Then sets up Windows itself: apps, PowerShell, Terminal, Neovim and VS Code.
# Optional, set first:
#   $env:DOTFILES_BRANCH   another branch
#   $env:DOTFILES_WINDOWS  'false' sets up WSL only
#   $env:DOTFILES_WSL      'false' sets up Windows only, and leaves WSL as it is

# Windows' own clone: its programs can't rely on files inside WSL.
function Install-WindowsSide([string]$branch) {
  foreach ($id in 'Git.Git', 'jdx.mise') {
    & winget.exe list --id $id --exact --accept-source-agreements *> $null
    if ($LASTEXITCODE -ne 0) {
      Write-Host "==> Installing $id"
      & winget.exe install --id $id --exact --silent --accept-source-agreements --accept-package-agreements
      if ($LASTEXITCODE -ne 0) { throw "Could not install $id." }
    }
  }
  # Programs installed just now are not on this window's PATH yet.
  $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')

  $clone = Join-Path $HOME 'dotfiles'
  if (Test-Path (Join-Path $clone '.git')) {
    & git.exe -C $clone pull --ff-only
  } else {
    & git.exe clone --branch $branch https://github.com/zbouslikhin/dotfiles.git $clone
    if ($LASTEXITCODE -ne 0) { throw 'Could not clone the dotfiles.' }
    & git.exe -C $clone remote set-url --push origin git@github.com:zbouslikhin/dotfiles.git
  }

  # home\ becomes mise's global config. A junction needs no admin rights.
  $config = Join-Path $HOME '.config\mise'
  $source = Join-Path $clone 'home'
  if ((Get-Item $config -Force -ErrorAction SilentlyContinue).Target -ne $source) {
    if (Test-Path $config) { Rename-Item $config "mise.backup-$(Get-Date -Format yyyyMMddHHmmss)" }
    New-Item -ItemType Directory -Force (Split-Path $config) | Out-Null
    New-Item -ItemType Junction -Path $config -Target $source | Out-Null
  }

  Write-Host '==> Applying the Windows setup (installers may ask for admin rights)'
  Push-Location $HOME
  try {
    & mise.exe bootstrap --yes --force-dotfiles
    if ($LASTEXITCODE -ne 0) { throw 'mise bootstrap failed; see above. Run the same command again to retry.' }
  } finally {
    Pop-Location
  }
}

function Install-Dotfiles {
  $env:WSL_UTF8 = '1'  # plain text from wsl.exe, not UTF-16
  $branch = if ($env:DOTFILES_BRANCH) { $env:DOTFILES_BRANCH } else { 'main' }

  if ($env:DOTFILES_WSL -eq 'false') {
    Install-WindowsSide $branch
    Write-Host '==> Done. Open a new terminal.'
    return
  }

  # Runs a command as root in Ubuntu. --exec skips WSL's own shell.
  function Root([string]$cmd) {
    & wsl.exe -d Ubuntu -u root --exec sh -c $cmd
    if ($LASTEXITCODE -ne 0) { throw "Failed in Ubuntu: $cmd" }
  }

  # 1. A WSL that supports systemd (the old built-in one has no --version).
  & wsl.exe --version *> $null
  if ($LASTEXITCODE -ne 0) {
    Write-Host '==> Installing WSL (approve the admin prompt)'
    Start-Process powershell.exe -Verb RunAs -Wait -ArgumentList '-Command', 'wsl --update; wsl --install --no-distribution'
    & wsl.exe --version *> $null
    if ($LASTEXITCODE -ne 0) { throw 'WSL needs a Windows restart. Restart, then run the same command again.' }
  }

  # 2. Ubuntu.
  if (@(& wsl.exe --list --quiet) -notcontains 'Ubuntu') {
    Write-Host '==> Installing Ubuntu'
    & wsl.exe --install -d Ubuntu --no-launch
  }

  # 3. A Linux user (the first one created is uid 1000), systemd, and the default user.
  $user = (& wsl.exe -d Ubuntu -u root --exec sh -c 'id -nu 1000 2>/dev/null || true')
  if ($LASTEXITCODE -ne 0) { throw 'Ubuntu did not start. Close some programs to free memory, or restart Windows, then run again.' }
  if (-not $user) {
    $user = $env:USERNAME.ToLower()
    Write-Host "==> Creating Linux user '$user'"
    Root "useradd -m -s /bin/bash -G sudo $user"
    & wsl.exe -d Ubuntu -u root --exec passwd $user
  }
  # DNS is pinned to 1.1.1.1: WSL's default DNS (relayed by Windows) can stop answering.
  $conf = "[boot]`nsystemd=true`n[user]`ndefault=$user`n[network]`ngenerateResolvConf=false"
  if ((& wsl.exe -d Ubuntu -u root --exec cat /etc/wsl.conf) -join "`n" -ne $conf) {
    Root "printf '$($conf -replace "`n", '\n')\n' > /etc/wsl.conf"
    Root 'rm -f /etc/resolv.conf && echo nameserver 1.1.1.1 > /etc/resolv.conf'
    & wsl.exe --terminate Ubuntu | Out-Null
  }

  # 4. bootstrap.sh, with password-free sudo for this run only.
  $sudoers = '/etc/sudoers.d/zz-dotfiles-bootstrap'
  Root "echo '$user ALL=(ALL) NOPASSWD: ALL' > $sudoers"
  try {
    # Download first: with `curl | sh`, a failed download still "succeeds".
    & wsl.exe -d Ubuntu -u $user --cd '~' --exec env "DOTFILES_BRANCH=$branch" sh -c `
      "curl -fsSL --retry 5 --retry-all-errors -o /tmp/bootstrap.sh https://raw.githubusercontent.com/zbouslikhin/dotfiles/$branch/bootstrap.sh && sh /tmp/bootstrap.sh"
    if ($LASTEXITCODE -ne 0) { throw 'bootstrap.sh failed; see above. Run the same command again to retry.' }
  } finally {
    Root "rm -f $sudoers"
  }
  if ($env:DOTFILES_WINDOWS -ne 'false') { Install-WindowsSide $branch }
  Write-Host "==> Done. Open Ubuntu from the Start menu; it starts in zsh."
}

Install-Dotfiles
