$ErrorActionPreference = "Stop"


Set-Location $PSScriptRoot #Localiza la raíz del proyecto.

Write-Host "========================================"
Write-Host "     BACKUP - SISTEMA DE BIBLIOTECA"
Write-Host "========================================"

$archivoConfig = $null

try {
    # Verifico que mongodump este instalado
    if (-not (Get-Command mongodump -ErrorAction SilentlyContinue)) {
        throw "mongodump no esta instalado o no se encuentra en PATH."
    }

    # Recupero configuracion desde .env
    $configJson = node cargar-config-backup.js

    if ($LASTEXITCODE -ne 0) {
        throw "No se pudo cargar la configuracion."
    }

    $config = $configJson | ConvertFrom-Json

    $nombreBD = $config.nombreBD

    # Creo directorio relativo de resguardos
    $directorioBase = ".\resguardos_tpi"

    if (-not (Test-Path $directorioBase)) {
        New-Item `
            -ItemType Directory `
            -Path $directorioBase | Out-Null
    }

    # Genero nombre con fecha y hora
    $fecha = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"

    $directorioBackup = Join-Path $directorioBase $fecha

    if (Test-Path $directorioBackup) {
        throw "Ya existe un backup con esa fecha y hora."
    }

    New-Item `
        -ItemType Directory `
        -Path $directorioBackup | Out-Null

    # Crear configuracion temporal para mongodump
    $archivoConfig = Join-Path `
        ([System.IO.Path]::GetTempPath()) `
        ("mongodb-backup-" + [guid]::NewGuid() + ".yml")

    $uriJson = ConvertTo-Json `
        -InputObject ([string]$config.uri) `
        -Compress

    Set-Content `
        -Path $archivoConfig `
        -Value "uri: $uriJson" `
        -Encoding ASCII

    Write-Host ""
    Write-Host "Base de datos: $nombreBD"
    Write-Host "Directorio: $directorioBackup"
    Write-Host "Inicio: $(Get-Date -Format 'dd/MM/yyyy HH:mm:ss')"
    Write-Host ""

    # Medir duracion del backup
    $cronometro = [System.Diagnostics.Stopwatch]::StartNew()

    # Ejecutar backup
    & mongodump `
        "--config=$archivoConfig" `
        "--db=$nombreBD" `
        "--out=$directorioBackup"

    $codigoSalida = $LASTEXITCODE

    $cronometro.Stop()

    if ($codigoSalida -ne 0) {
        throw "mongodump finalizo con errores. Backup no valido."
    }

    # Calcular cantidad de archivos y tamanio
    $archivos = Get-ChildItem `
        -Path $directorioBackup `
        -Recurse `
        -File

    $totalBytes = ($archivos | Measure-Object `
        -Property Length -Sum).Sum

    $duracion = $cronometro.Elapsed.TotalSeconds

    Write-Host ""
    Write-Host "========================================"
    Write-Host "BACKUP REALIZADO CORRECTAMENTE" -ForegroundColor Green
    Write-Host "========================================"

    Write-Host "Base de datos: $nombreBD"
    Write-Host "Ruta: $directorioBackup"
    Write-Host "Archivos generados: $($archivos.Count)"
    Write-Host "Tamanio: $totalBytes bytes"
    Write-Host "Duracion: $([math]::Round($duracion, 2)) segundos"
    Write-Host "Finalizacion: $(Get-Date -Format 'dd/MM/yyyy HH:mm:ss')"

}
catch {
    Write-Host ""
    Write-Host "ERROR DURANTE EL BACKUP" -ForegroundColor Red
    Write-Host $_.Exception.Message

    exit 1
}
finally {
    # Eliminar configuracion temporal con credenciales
    if ($archivoConfig -and (Test-Path $archivoConfig)) {
        Remove-Item $archivoConfig -Force
    }
}