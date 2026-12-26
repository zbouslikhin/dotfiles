# PowerShell 7, set up like zsh on the other machines where it can be.
(&mise activate pwsh) | Out-String | Invoke-Expression

Set-PSReadLineOption -EditMode Vi -HistoryNoDuplicates -PredictionSource History
Set-PSReadLineKeyHandler -Key Tab -Function MenuComplete
Set-PSReadLineKeyHandler -Key UpArrow -Function HistorySearchBackward
Set-PSReadLineKeyHandler -Key DownArrow -Function HistorySearchForward

Set-Alias ff fzf
Remove-Item Alias:ls -ErrorAction SilentlyContinue
function ls { eza --long --header --icons=auto @args }
function lsa { ls --all @args }
function la { eza -a @args }
function ll { eza -l @args }
function lla { eza -la @args }
function lt { eza --tree @args }

# yazi, leaving the shell in the folder it was closed in.
function y {
  $file = [System.IO.Path]::GetTempFileName()
  yazi @args --cwd-file="$file"
  $folder = Get-Content -Raw -Encoding utf8 $file
  if ($folder -and $folder -ne $PWD.Path) { Set-Location -LiteralPath $folder.Trim() }
  Remove-Item $file
}

(&zoxide init powershell) | Out-String | Invoke-Expression
(&carapace _carapace powershell) | Out-String | Invoke-Expression
(&starship init powershell) | Out-String | Invoke-Expression
