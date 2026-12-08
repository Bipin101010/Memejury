[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root

$demoDir = Join-Path $root 'demo'
if (-not (Test-Path -LiteralPath $demoDir)) {
  New-Item -ItemType Directory -Path $demoDir | Out-Null
}

if (-not (Test-Path -LiteralPath (Join-Path $root 'dist\client\game.html'))) {
  throw "dist/client/game.html is missing. Run 'npm run build' before starting the preview."
}

$serverDefs = @(
  [pscustomobject]@{
    Name = 'day'
    Session = 'day'
    Port = 4173
    LogPath = (Join-Path $demoDir 'preview-day.log')
  },
  [pscustomobject]@{
    Name = 'night'
    Session = 'night'
    Port = 4174
    LogPath = (Join-Path $demoDir 'preview-night.log')
  }
)

function Test-PreviewHealth {
  param([int]$Port)
  try {
    $response = Invoke-WebRequest -Uri ("http://127.0.0.1:{0}/api/health" -f $Port) -UseBasicParsing -TimeoutSec 2
    return ($response.StatusCode -eq 200)
  } catch {
    return $false
  }
}

function Get-ListeningPid {
  param([int]$Port)
  try {
    $connection = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction Stop | Select-Object -First 1
    if ($null -ne $connection) {
      return [int]$connection.OwningProcess
    }
  } catch {
    # Fall back to netstat below.
  }
  try {
    $line = netstat -ano -p tcp | Select-String -Pattern ("TCP\s+\S*:{0}\s+\S+\s+LISTENING\s+(\d+)" -f $Port) | Select-Object -First 1
    if ($null -ne $line) {
      $match = [regex]::Match($line.Line, 'LISTENING\s+(\d+)')
      if ($match.Success) {
        return [int]$match.Groups[1].Value
      }
    }
  } catch {
    # No PID could be resolved.
  }
  return $null
}

function Wait-PreviewHealth {
  param([int]$Port, [int]$TimeoutSeconds = 15)
  $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
  do {
    if (Test-PreviewHealth -Port $Port) {
      return $true
    }
    Start-Sleep -Milliseconds 300
  } while ((Get-Date) -lt $deadline)
  return $false
}

function Start-PreviewServer {
  param($Definition)
  $node = (Get-Command node -ErrorAction Stop).Source
  $cmd = (Get-Command cmd.exe -ErrorAction Stop).Source
  $command = 'set "PREVIEW_SESSION={0}" && set "PORT={1}" && "{2}" --experimental-strip-types tools\preview-server.ts > "{3}" 2>&1' -f $Definition.Session, $Definition.Port, $node, $Definition.LogPath
  $argumentLine = '/d /s /c ' + $command
  return Start-Process -FilePath $cmd -ArgumentList $argumentLine -WorkingDirectory $root -WindowStyle Hidden -PassThru
}

$results = @()

foreach ($definition in $serverDefs) {
  $healthUrl = "http://127.0.0.1:{0}/api/health" -f $definition.Port
  $gameUrl = "http://127.0.0.1:{0}/game.html?screen=court" -f $definition.Port
  $healthy = Test-PreviewHealth -Port $definition.Port
  $reused = $false
  $conflict = $false
  $startedPid = $null
  $serverPid = $null

  if ($healthy) {
    $reused = $true
    $serverPid = Get-ListeningPid -Port $definition.Port
    Write-Host ("[{0}] Reusing healthy server on port {1}." -f $definition.Name, $definition.Port)
  } else {
    $existingPid = Get-ListeningPid -Port $definition.Port
    if ($null -ne $existingPid) {
      $conflict = $true
      $serverPid = $existingPid
      Write-Warning ("[{0}] Port {1} is in use by PID {2}, but {3} did not return 200." -f $definition.Name, $definition.Port, $existingPid, $healthUrl)
    } else {
      $process = Start-PreviewServer -Definition $definition
      $startedPid = $process.Id
      Write-Host ("[{0}] Starting on port {1} (launcher PID {2})." -f $definition.Name, $definition.Port, $startedPid)
      $healthy = Wait-PreviewHealth -Port $definition.Port -TimeoutSeconds 15
      if ($healthy) {
        $serverPid = Get-ListeningPid -Port $definition.Port
        if ($null -eq $serverPid) {
          $serverPid = $startedPid
        }
        Write-Host ("[{0}] Ready on port {1} (PID {2})." -f $definition.Name, $definition.Port, $serverPid)
      } else {
        Write-Warning ("[{0}] Did not become healthy within 15s on port {1}. See {2}." -f $definition.Name, $definition.Port, $definition.LogPath)
      }
    }
  }

  $results += [pscustomobject]@{
    name = $definition.Name
    session = $definition.Session
    port = $definition.Port
    pid = $serverPid
    launcherPid = $startedPid
    reused = $reused
    conflict = $conflict
    healthy = $healthy
    healthUrl = $healthUrl
    gameUrl = $gameUrl
    logPath = $definition.LogPath
  }
}

$payload = [pscustomobject]@{
  generatedAt = (Get-Date).ToUniversalTime().ToString('o')
  root = $root
  caveat = 'Local preview only: sample/house data and mocked APIs, not the live Reddit/Devvit runtime.'
  servers = @($results)
}

$json = $payload | ConvertTo-Json -Depth 5
$jsonPath = Join-Path $demoDir 'preview-pids.json'
[System.IO.File]::WriteAllText($jsonPath, $json, (New-Object System.Text.UTF8Encoding($false)))

Write-Host ''
foreach ($result in $results) {
  $state = if ($result.healthy) { 'healthy' } elseif ($result.conflict) { 'conflict' } else { 'unhealthy' }
  Write-Host ("{0}: {1} (port {2}, PID {3}, log {4})" -f $result.name, $state, $result.port, $result.pid, $result.logPath)
}
Write-Host ("PIDs written to {0}" -f $jsonPath)
Write-Host ''
Write-Host 'Local preview caveat: sample/house data and mocked APIs, not the live Reddit/Devvit runtime.'
Write-Host 'Restart later: powershell -ExecutionPolicy Bypass -File tools/start-preview.ps1'

if ($results.Where({ -not $_.healthy }).Count -gt 0) {
  exit 1
}