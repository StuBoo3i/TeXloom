param(
  [string]$Makensis,
  [string]$DownloadCache
)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../..')).Path
$release = Join-Path $repo 'release'
if (!$DownloadCache) { $DownloadCache = Join-Path $release 'cache' }
$null = New-Item -ItemType Directory -Force -Path $release, $DownloadCache
$DownloadCache = (Resolve-Path -LiteralPath $DownloadCache).Path
$stage = Join-Path $release ('stage-' + [Guid]::NewGuid().ToString('N'))
$tools = Join-Path $stage 'runtime'
$setup = Join-Path $release 'TeXloom-Setup-x64.exe'

function Invoke-Checked([string]$Executable, [string[]]$Arguments) {
  & $Executable @Arguments
  if ($LASTEXITCODE -ne 0) { throw "$Executable exited with code $LASTEXITCODE" }
}

function Get-Archive([string]$Name, [string]$Url, [string]$Sha256) {
  $archive = Join-Path $DownloadCache $Name
  if (!(Test-Path -LiteralPath $archive) -or (Get-FileHash -LiteralPath $archive).Hash -ne $Sha256) {
    $partial = $archive + '.' + [Guid]::NewGuid().ToString('N') + '.part'
    try {
      Invoke-Checked 'curl.exe' @('--fail', '--location', '--silent', '--show-error', '--max-time', '180', '--output', $partial, $Url)
      if ((Get-FileHash -LiteralPath $partial).Hash -ne $Sha256) { throw "Checksum mismatch: $Name" }
      Move-Item -LiteralPath $partial -Destination $archive -Force
    } finally {
      if (Test-Path -LiteralPath $partial) { Remove-Item -LiteralPath $partial }
    }
  }
  return $archive
}

function Export-AppIcon([string]$Output) {
  Add-Type -AssemblyName System.Drawing
  $original = [System.Drawing.Bitmap]::new((Join-Path $repo 'client/public/icon.png'))
  $bitmap = [System.Drawing.Bitmap]::new($original, 256, 256)
  $png = [System.IO.MemoryStream]::new()
  $icon = [System.IO.BinaryWriter]::new([System.IO.File]::Create($Output))
  try {
    $bitmap.Save($png, [System.Drawing.Imaging.ImageFormat]::Png)
    $icon.Write([uint16]0)
    $icon.Write([uint16]1)
    $icon.Write([uint16]1)
    $icon.Write([uint32]0)
    $icon.Write([uint16]1)
    $icon.Write([uint16]32)
    $icon.Write([uint32]$png.Length)
    $icon.Write([uint32]22)
    $icon.Write($png.ToArray())
  } finally {
    $icon.Dispose()
    $png.Dispose()
    $bitmap.Dispose()
    $original.Dispose()
  }
}

if (!$Makensis) {
  $found = Get-Command makensis.exe -ErrorAction SilentlyContinue
  if ($found) { $Makensis = $found.Source }
  else { $Makensis = Join-Path ${env:ProgramFiles(x86)} 'NSIS/makensis.exe' }
}
if (!(Test-Path -LiteralPath $Makensis -PathType Leaf)) { throw 'Install NSIS or pass -Makensis <path to makensis.exe>.' }
$Makensis = (Resolve-Path -LiteralPath $Makensis).Path

Push-Location -LiteralPath $repo
try {
  $null = New-Item -ItemType Directory -Path $tools, (Join-Path $tools 'git') -Force
  $version = (Get-Content -Raw package.json | ConvertFrom-Json).version
  $fileVersion = ($version -split '-')[0] + '.0'
  $nodeVersion = '24.15.0'
  $nodeFolder = "node-v$nodeVersion-win-x64"
  $nodeName = "$nodeFolder.zip"
  $nodeBase = "https://nodejs.org/dist/v$nodeVersion"
  $checksums = (Invoke-WebRequest -UseBasicParsing "$nodeBase/SHASUMS256.txt").Content
  $nodeHash = [regex]::Match($checksums, '(?m)^([a-f0-9]{64})  ' + [regex]::Escape($nodeName) + '\r?$').Groups[1].Value
  if (!$nodeHash) { throw 'The official Node.js checksum is missing.' }
  $nodeZip = Get-Archive $nodeName "$nodeBase/$nodeName" $nodeHash
  $gitName = 'MinGit-2.56.1.2-64-bit.zip'
  $gitZip = Get-Archive $gitName "https://github.com/git-for-windows/git/releases/download/v2.56.1.windows.2/$gitName" 'e9a9cad9be796c049d2bf709aadb728d85615011675b8e0c67548bda66f30d28'
  Invoke-Checked 'tar.exe' @('-xf', $nodeZip, '-C', $tools, "$nodeFolder/node.exe", "$nodeFolder/LICENSE")
  Move-Item -LiteralPath (Join-Path $tools "$nodeFolder/node.exe") -Destination (Join-Path $tools 'node.exe')
  Move-Item -LiteralPath (Join-Path $tools "$nodeFolder/LICENSE") -Destination (Join-Path $tools 'node-LICENSE')
  Remove-Item -LiteralPath (Join-Path $tools $nodeFolder)
  Invoke-Checked 'tar.exe' @('-xf', $gitZip, '-C', (Join-Path $tools 'git'))
  Copy-Item -LiteralPath 'runtime/tectonic.exe' -Destination $tools
  Copy-Item -LiteralPath 'LICENSE', 'THIRD_PARTY_NOTICES.md', 'licenses', 'package.json', 'package-lock.json' -Destination $stage -Recurse

  Invoke-Checked 'npm.cmd' @('run', 'build', '--', '--outDir', (Join-Path $stage 'dist'))
  Invoke-Checked (Join-Path $repo 'node_modules/.bin/tsc.cmd') @('-p', 'tsconfig.server.json', '--outDir', $stage)
  Invoke-Checked 'npm.cmd' @('ci', '--prefix', $stage, '--omit=dev', '--prefer-offline', '--no-audit', '--no-fund')

  $seed = Join-Path $DownloadCache ('tectonic-' + (Get-FileHash -LiteralPath 'runtime/tectonic.exe').Hash.Substring(0, 16))
  $fixture = Join-Path $stage 'sample.tex'
  $writeTemplate = Join-Path $stage 'write-template.mjs'
  @'
import { writeFileSync } from 'node:fs'
import { defaultTex } from './server/project-template.js'
writeFileSync(process.argv[2], defaultTex('TeXloom'))
'@ | Set-Content -LiteralPath $writeTemplate -Encoding Ascii
  Invoke-Checked (Join-Path $tools 'node.exe') @($writeTemplate, $fixture)
  Remove-Item -LiteralPath $writeTemplate
  $previousCache = $env:TECTONIC_CACHE_DIR
  $env:TECTONIC_CACHE_DIR = $seed
  $templateArgs = @('-X', 'compile', '--untrusted', '--outdir', $stage, $fixture)
  try {
    & (Join-Path $tools 'tectonic.exe') @templateArgs '--only-cached'
    if ($LASTEXITCODE -ne 0) {
      Invoke-Checked (Join-Path $tools 'tectonic.exe') $templateArgs
      Invoke-Checked (Join-Path $tools 'tectonic.exe') ($templateArgs + '--only-cached')
    }
  } finally { $env:TECTONIC_CACHE_DIR = $previousCache }
  Copy-Item -LiteralPath $seed -Destination (Join-Path $tools 'tex-cache') -Recurse
  Remove-Item -LiteralPath $fixture, (Join-Path $stage 'sample.pdf')

  $icon = Join-Path $stage 'TeXloom.ico'
  Export-AppIcon $icon
  $compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
  Invoke-Checked $compiler @('/nologo', '/platform:x64', '/target:winexe', "/win32icon:$icon", "/out:$(Join-Path $stage 'TeXloom.exe')", (Join-Path $PSScriptRoot 'Launcher.cs'))
  Invoke-Checked $Makensis @('/V2', "/DSTAGE=$stage", "/DOUTPUT=$setup", "/DAPP_VERSION=$version", "/DFILE_VERSION=$fileVersion", (Join-Path $PSScriptRoot 'installer.nsi'))
  $hash = (Get-FileHash -LiteralPath $setup).Hash.ToLowerInvariant()
  Set-Content -LiteralPath "$setup.sha256" -Encoding Ascii -Value "$hash  $([IO.Path]::GetFileName($setup))"
  Write-Host "Built $setup"
} finally {
  Pop-Location
  if (Test-Path -LiteralPath $stage) {
    $releaseRoot = (Resolve-Path -LiteralPath $release).Path
    $stagePath = (Resolve-Path -LiteralPath $stage).Path
    if ((Split-Path -Parent $stagePath) -eq $releaseRoot -and (Split-Path -Leaf $stagePath) -match '^stage-[0-9a-f]{32}$') {
      Remove-Item -LiteralPath $stagePath -Recurse -Force
    }
  }
}
