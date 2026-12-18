# Build the Windows host from this fork, with the fork web files inside.
#
#   powershell -File scripts\hkt\build-windows.ps1 -Version 2.2.0 -WebDir C:\path\to\Web `
#     -UpdateManifestUrl https://example.ts.net/hkt/updates/latest.json -OutputDir C:\path\to\dist
#
# WebDir is the output of scripts/hkt/build-web.sh (app.js, style.css, hkt-*.json ...).
# Produces TailRemote-<v>-windows-x64.zip and -setup.exe in OutputDir (unsigned;
# an unsigned host does not require signed updates). Prints [n/4] steps.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Version,
    [Parameter(Mandatory)][string]$WebDir,
    [string]$UpdateManifestUrl = '',
    [string]$OutputDir = (Join-Path $env:LOCALAPPDATA 'TailRemoteBuild\hkt-dist')
)
$ErrorActionPreference = 'Stop'
$sw = [Diagnostics.Stopwatch]::StartNew()
$root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
function Step($n, $text) { Write-Output ("[{0}/4] {1} ({2:n0}s)" -f $n, $text, $sw.Elapsed.TotalSeconds) }

Step 1 'Load Visual Studio C++ environment'
$vswhere = "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe"
$vs = & $vswhere -latest -version '[17.0,18.0)' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
if (-not $vs) { throw 'Visual Studio 2022 with C++ tools not found' }
Import-Module "$vs\Common7\Tools\Microsoft.VisualStudio.DevShell.dll"
Enter-VsDevShell -VsInstallPath $vs -SkipAutomaticLocation -DevCmdArguments '-arch=x64' | Out-Null
# Use the CMake that ships with Visual Studio (other cmake shims on PATH may not work).
$env:PATH = "$vs\Common7\IDE\CommonExtensions\Microsoft\CMake\CMake\bin;" + (($env:PATH -split ';' | Where-Object { $_ -notlike '*pyenv*' }) -join ';')
Write-Output ('  vs: ' + $vs)
Write-Output ('  cmake: ' + (Get-Command cmake).Source)

Step 2 "Build host $Version"
$out = & "$root\windows\build.ps1" -Architecture x64 -Version $Version -UpdateManifestUrl $UpdateManifestUrl | Select-Object -Last 1
if (-not (Test-Path "$out\TailRemote.exe")) { throw "build output missing: $out" }

Step 3 'Put the fork web files into the build'
foreach ($name in 'app.js', 'style.css', 'index.html', 'hkt-build.json', 'hkt-config.json') {
    if (-not (Test-Path (Join-Path $WebDir $name))) { throw "missing $name in $WebDir" }
}
Remove-Item -Recurse -Force "$out\Web"
Copy-Item -Recurse -Force $WebDir "$out\Web"
Get-ChildItem "$out\Web" | ForEach-Object { Write-Output ('  ' + $_.Name) }

Step 4 'Package zip and setup.exe'
New-Item -ItemType Directory -Force $OutputDir | Out-Null
# release.ps1 passes inline Python through the command line, which Windows
# PowerShell 5.1 mangles; run it with PowerShell 7 (pwsh) like the official CI.
$pwsh = (Get-Command pwsh -ErrorAction SilentlyContinue).Source
if (-not $pwsh) { throw 'PowerShell 7 (pwsh) is required for packaging' }
# The fork viewer is bigger than the official one; allow the setup over 500 KB.
$env:TAILREMOTE_ALLOW_OVER_500KB = '1'
& $pwsh -NoProfile -ExecutionPolicy Bypass -File "$root\windows\release.ps1" -Architecture x64 -Version $Version -OutputDir $OutputDir -SkipBuild
if ($LASTEXITCODE) { throw 'release packaging failed' }
Get-ChildItem $OutputDir -Filter "TailRemote-$Version-*" | ForEach-Object { Write-Output ('  ' + $_.Name + ' ' + $_.Length) }
Write-Output ("Done in {0:n0}s: $out" -f $sw.Elapsed.TotalSeconds)
