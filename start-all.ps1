# Starts every Signatures server in its own labelled Windows Terminal tab.
# Already-running servers are skipped.   Usage:  .\start-all.ps1
#
#   API              http://localhost:4000      everyone (all apps talk to it)
#   ADMIN dashboard  http://localhost:5174      owner / admin
#   BRANCH dashboard http://localhost:5173      branch staff & managers
#   CUSTOMER app     Expo, port 8081           customers (phone, Expo Go)
#   DRIVER app       Expo, port 8082           drivers   (phone, Expo Go)

$root = $PSScriptRoot

$servers = @(
  @{ Name = 'API';      Who = 'everyone - all apps talk to this'; Port = 4000; Color = '#6B7280'; Dir = 'backend';                         Cmd = 'npm run dev' },
  @{ Name = 'ADMIN';    Who = 'owner / admin  ->  http://localhost:5174';   Port = 5174; Color = '#7C3AED'; Dir = 'apps\admin_dashboard';  Cmd = 'npm run dev' },
  @{ Name = 'BRANCH';   Who = 'branch staff  ->  http://localhost:5173';    Port = 5173; Color = '#2563EB'; Dir = 'apps\branch_dashboard'; Cmd = 'npm run dev' },
  @{ Name = 'CUSTOMER'; Who = 'customer app - scan QR with Expo Go';        Port = 8081; Color = '#16A34A'; Dir = 'apps\customer_app\customer-mobile'; Cmd = 'npx expo start --port 8081' },
  @{ Name = 'DRIVER';   Who = 'driver app - scan QR with Expo Go';          Port = 8082; Color = '#EA580C'; Dir = 'apps\driver_app';       Cmd = 'npx expo start --port 8082' }
)

function Test-PortListening([int]$Port) {
  [bool](Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue)
}

function Get-TabCommand($s) {
  # Encoded so Windows Terminal never sees the ';' inside (it would split tabs).
  $title = "$($s.Name) :$($s.Port)"
  $script = "`$Host.UI.RawUI.WindowTitle = '$title'`n" +
            "Remove-Item Env:NO_COLOR -ErrorAction SilentlyContinue`n" +  # conflicts with FORCE_COLOR -> Node warning spam
            "Write-Host ''`n" +
            "Write-Host '  $($s.Name)  -  $($s.Who)  ' -ForegroundColor Black -BackgroundColor White`n" +
            "Write-Host ''`n" +
            $s.Cmd
  [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($script))
}

$toStart = @()
foreach ($s in $servers) {
  if (Test-PortListening $s.Port) {
    Write-Host ("{0,-9} already running on port {1} - skipped" -f $s.Name, $s.Port) -ForegroundColor DarkGray
  } else {
    Write-Host ("{0,-9} starting on port {1}" -f $s.Name, $s.Port) -ForegroundColor Green
    $toStart += $s
  }
}

if ($toStart.Count -eq 0) {
  Write-Host 'Everything is already running.'
  return
}

if (Get-Command wt.exe -ErrorAction SilentlyContinue) {
  $tabs = foreach ($s in $toStart) {
    $dir = Join-Path $root $s.Dir
    "new-tab --title `"$($s.Name) :$($s.Port)`" --suppressApplicationTitle --tabColor `"$($s.Color)`" -d `"$dir`" " +
    "powershell -NoExit -NoProfile -EncodedCommand $(Get-TabCommand $s)"
  }
  Start-Process wt.exe -ArgumentList ($tabs -join ' ; ')
} else {
  # No Windows Terminal: one PowerShell window per server instead.
  foreach ($s in $toStart) {
    Start-Process powershell -WorkingDirectory (Join-Path $root $s.Dir) `
      -ArgumentList "-NoExit -NoProfile -EncodedCommand $(Get-TabCommand $s)"
  }
}
