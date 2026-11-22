# Tiny local web server for the Perfume Compliance Assistant. Needs nothing installed: only Windows PowerShell 5.1 (built into Windows 10 and 11).
# It serves this folder on http://localhost:8765/ and only to this computer. No admin rights are needed.
# The port is fixed on purpose: the browser keeps your saved project per address, so the address must not change.
param([int]$Port = 8765, [switch]$NoBrowser)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$page = 'PerfumeCompliance.html'
$url = "http://localhost:$Port/$page"

function Test-Running {
  try { return ((Invoke-WebRequest -UseBasicParsing -Uri "http://localhost:$Port/ping" -TimeoutSec 2).Content -eq 'perfume-compliance') } catch { return $false }
}

if (Test-Running) {
  Write-Host "The app is already running. Opening it in your browser: $url"
  if (-not $NoBrowser) { Start-Process $url }
  exit 0
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
try { $listener.Start() } catch {
  Write-Host ''
  Write-Host "Port $Port is used by another program, so the app cannot start there."
  Write-Host 'Close the other program, or use the file PerfumeCompliance.html directly (double-click it).'
  Write-Host 'Do not change the port: your saved project belongs to this address.'
  Read-Host 'Press Enter to close'
  exit 1
}

Write-Host ''
Write-Host '  Perfume Compliance Assistant'
Write-Host "  Running at $url"
Write-Host '  Your formulas stay on this computer. Close this window to stop the app.'
Write-Host ''
if (-not $NoBrowser) { Start-Process $url }

try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $res = $ctx.Response
    try {
      $path = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath)
      if ($path -eq '/ping') {
        $bytes = [Text.Encoding]::UTF8.GetBytes('perfume-compliance'); $res.ContentType = 'text/plain'
      } else {
        if ($path -eq '/' -or $path -eq '') { $path = "/$page" }
        # only the app page is served: nothing else in the folder, nothing above it
        if ($path.TrimStart('/') -ne $page -or -not (Test-Path -LiteralPath (Join-Path $root $page) -PathType Leaf)) {
          $res.StatusCode = 404; $bytes = [Text.Encoding]::UTF8.GetBytes('Not found')
        } else {
          $res.ContentType = 'text/html; charset=utf-8'
          $bytes = [IO.File]::ReadAllBytes((Join-Path $root $page))
        }
      }
      $res.ContentLength64 = $bytes.Length
      $res.OutputStream.Write($bytes, 0, $bytes.Length)
    } catch { $res.StatusCode = 500 } finally { $res.OutputStream.Close() }
  }
} finally { $listener.Stop() }
