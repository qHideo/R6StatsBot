# Deploy the compiled bot plus the SiegeTracker web dashboard to WitherPanel.
#
#   powershell -File scripts\deploy-dashboard.ps1
#
# Uploads dist/ and public/index.html to the server root, decompresses the
# archive, deletes it, then restarts the server. The stats.cc key stays on the
# server; this script only reads the WitherPanel client API key.
param(
  [string]$ServerId = "dd06d6dc",
  [string]$PanelBase = "https://witherpanel.com/api/client",
  [string]$SecretsPath = "C:\Users\Tyler\.secrets\witherpanel.env",
  [string]$BotPath = (Split-Path -Parent $PSScriptRoot),
  [string]$DashboardPath = (Join-Path (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)) "SiegeTracker\web\index.html")
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $SecretsPath)) { throw "Secrets file not found: $SecretsPath" }
if (-not (Test-Path (Join-Path $BotPath "dist"))) { throw "Build the bot first: npm run build" }
if (-not (Test-Path $DashboardPath)) { throw "Build the dashboard first: node web/build.mjs" }

$envLines = Get-Content $SecretsPath | Where-Object { $_ -match "=" -and $_ -notmatch "^\s*#" }
$envMap = @{}
foreach ($line in $envLines) {
  $parts = $line -split "=", 2
  $envMap[$parts[0].Trim()] = $parts[1].Trim()
}
$key = $envMap["WITHERPANEL_API_KEY"]
if (-not $key) { throw "WITHERPANEL_API_KEY is missing from $SecretsPath" }

$headers = @{
  Authorization = "Bearer $key"
  Accept = "application/json"
  "User-Agent" = "Mozilla/5.0"
}

$stage = Join-Path $env:TEMP ("r6web-" + [guid]::NewGuid().ToString("N"))
$zipName = "r6web-" + (Get-Date -Format "yyyyMMddHHmmss") + ".zip"
$zipPath = Join-Path $env:TEMP $zipName

try {
  New-Item -ItemType Directory -Path $stage | Out-Null
  Copy-Item -Path (Join-Path $BotPath "dist") -Destination (Join-Path $stage "dist") -Recurse
  New-Item -ItemType Directory -Path (Join-Path $stage "public") | Out-Null
  Copy-Item -Path $DashboardPath -Destination (Join-Path $stage "public\index.html")

  Add-Type -AssemblyName System.IO.Compression
  Add-Type -AssemblyName System.IO.Compression.FileSystem

  $stream = [System.IO.File]::Open($zipPath, [System.IO.FileMode]::Create)
  $archive = New-Object System.IO.Compression.ZipArchive($stream, [System.IO.Compression.ZipArchiveMode]::Create)
  foreach ($file in (Get-ChildItem -Path $stage -Recurse -File)) {
    $relative = $file.FullName.Substring($stage.Length + 1).Replace("\", "/")
    $entry = $archive.CreateEntry($relative)
    $target = $entry.Open()
    $source = [System.IO.File]::OpenRead($file.FullName)
    try { $source.CopyTo($target) } finally { $source.Dispose(); $target.Dispose() }
  }
  $archive.Dispose()
  $stream.Dispose()

  Write-Output ("Archive: " + (Get-Item $zipPath).Length + " bytes")

  $upload = Invoke-RestMethod -Uri "$PanelBase/servers/$ServerId/files/upload?directory=%2F" -Headers $headers -UseBasicParsing
  $uploadUrl = $upload.attributes.url

  Add-Type -AssemblyName System.Net.Http
  $client = New-Object System.Net.Http.HttpClient
  $form = New-Object System.Net.Http.MultipartFormDataContent
  $bytes = [System.IO.File]::ReadAllBytes($zipPath)
  $fileContent = New-Object System.Net.Http.ByteArrayContent -ArgumentList (, $bytes)
  $fileContent.Headers.ContentType = New-Object System.Net.Http.Headers.MediaTypeHeaderValue("application/zip")
  $form.Add($fileContent, "files", $zipName)
  $response = $client.PostAsync($uploadUrl, $form).Result
  if (-not $response.IsSuccessStatusCode) {
    throw ("Upload failed: " + $response.StatusCode + " " + $response.Content.ReadAsStringAsync().Result)
  }
  Write-Output "Uploaded."

  $body = @{ root = "/"; file = $zipName } | ConvertTo-Json -Compress
  Invoke-RestMethod -Uri "$PanelBase/servers/$ServerId/files/decompress" -Method Post -Headers $headers -ContentType "application/json" -Body $body | Out-Null
  Write-Output "Decompressed."

  $body = @{ root = "/"; files = @($zipName) } | ConvertTo-Json -Compress
  Invoke-RestMethod -Uri "$PanelBase/servers/$ServerId/files/delete" -Method Post -Headers $headers -ContentType "application/json" -Body $body | Out-Null
  Write-Output "Removed the archive."

  Invoke-RestMethod -Uri "$PanelBase/servers/$ServerId/power" -Method Post -Headers $headers -ContentType "application/json" -Body '{"signal":"restart"}' | Out-Null
  Write-Output "Restart requested. The dashboard is at the server's root URL after it boots."
}
finally {
  if (Test-Path $stage) { Remove-Item -Path $stage -Recurse -Force }
  if (Test-Path $zipPath) { Remove-Item -Path $zipPath -Force }
}
