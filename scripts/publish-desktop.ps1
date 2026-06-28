#Requires -Version 5.1
$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $PSScriptRoot
$Dist = Join-Path $Root "dist"
$AppOut = Join-Path $Dist "app"
$ZipPath = Join-Path $Root "PoE-Craft-Tracker-win-x64.zip"

Push-Location $Root
try {
    if (Test-Path $Dist) {
        Remove-Item $Dist -Recurse -Force
    }

    Write-Host "Publishing web app to dist/app..."
    dotnet publish PoeCraftTracker.csproj `
        -c Release `
        -r win-x64 `
        --self-contained true `
        -o $AppOut

    Write-Host "Publishing desktop launcher to dist/..."
    dotnet publish PoeCraftTracker.Desktop/PoeCraftTracker.Desktop.csproj `
        -c Release `
        -r win-x64 `
        --self-contained true `
        -o $Dist

    if (Test-Path $ZipPath) {
        Remove-Item $ZipPath -Force
    }

    Write-Host "Creating $ZipPath..."
    Compress-Archive -Path (Join-Path $Dist "*") -DestinationPath $ZipPath

    Write-Host "Done. Output:"
    Write-Host "  Folder: $Dist"
    Write-Host "  Zip:    $ZipPath"
}
finally {
    Pop-Location
}
