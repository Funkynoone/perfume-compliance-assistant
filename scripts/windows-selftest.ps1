# Packages the app, unzips it like the assessor would (into a folder with spaces), starts the local server
# from the unzipped copy, and runs the Edge and Chrome end-to-end checks on both the file and the server.
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
npm run package | Select-Object -Last 3
$base = Join-Path $env:TEMP 'Perfume test folder'
if (Test-Path $base) { Remove-Item $base -Recurse -Force }
New-Item -ItemType Directory $base | Out-Null
Expand-Archive -Path (Get-ChildItem release\*.zip | Select-Object -First 1).FullName -DestinationPath $base
$dir = "$base\PerfumeCompliance"
$server = Start-Process powershell -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$dir\serve.ps1`" -NoBrowser" -WindowStyle Hidden -PassThru
Start-Sleep -Seconds 3
try {
  Write-Host "`n##### FILE (double-click) #####"
  node scripts/e2e-windows.mjs "$dir\PerfumeCompliance.html" both
  Write-Host "`n##### LOCAL SERVER (Start.bat) #####"
  node scripts/e2e-windows.mjs "$dir\PerfumeCompliance.html" both --url http://localhost:8765/PerfumeCompliance.html
} finally {
  Stop-Process -Id $server.Id -Force -ErrorAction SilentlyContinue
}
