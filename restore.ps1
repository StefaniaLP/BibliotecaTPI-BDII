param(
    [Parameter(Mandatory = $true)]
    [string]$FechaBackup
)

$ErrorActionPreference = "Stop"

Set-Location $PSScriptRoot

Write-Host "========================================"
Write-Host "   RESTAURACION - SISTEMA DE BIBLIOTECA"
Write-Host "========================================"

$archivoConfig = $null

try {
    # Verificar herramienta de restauracion
    if (-not (Get-Command mongorestore -ErrorAction SilentlyContinue)) {
        throw "mongorestore no esta instalado o no se encuentra en PATH."
    }

    # Validar formato del directorio
    if ($FechaBackup -notmatch '^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}$') {
        throw "Formato de fecha de backup incorrecto."
    }

    # Recuperar configuracion de restauracion
    $configJson = node cargar-config-backup.js --restore

    if ($LASTEXITCODE -ne 0) {
        throw "No se pudo cargar la configuracion."
    }

    $config = $configJson | ConvertFrom-Json

    $nombreBD = $config.nombreBD

    # Proteger la base de datos original.
    if ($nombreBD -cne "biblioteca_restore") {
        throw "La restauracion solo esta permitida en biblioteca_restore."
    }

    # Localizar el respaldo
    $directorioBackup = Join-Path `
        ".\resguardos_tpi" `
        $FechaBackup

    $directorioOrigen = Join-Path `
        $directorioBackup `
        "biblioteca"

    if (-not (Test-Path $directorioOrigen -PathType Container)) {
        throw "No se encontro el backup seleccionado."
    }

    # Verificar archivos necesarios
    foreach ($coleccion in @("libros", "socios", "prestamos")) {

        $archivoBson = Join-Path `
            $directorioOrigen `
            "$coleccion.bson"

        $archivoMetadata = Join-Path `
            $directorioOrigen `
            "$coleccion.metadata.json"

        if (-not (Test-Path $archivoBson)) {
            throw "Falta el archivo BSON de $coleccion."
        }

        if (-not (Test-Path $archivoMetadata)) {
            throw "Faltan los metadatos de $coleccion."
        }
    }

    Write-Host ""
    Write-Host "Backup seleccionado: $FechaBackup"
    Write-Host "Base original: biblioteca"
    Write-Host "Base destino: $nombreBD"
    Write-Host "Ruta: $directorioBackup"
    Write-Host ""
    Write-Host "La base original no sera modificada."
    Write-Host "Utilizar una base destino vacia."

    $confirmacion = Read-Host "Confirma la restauracion? (S/N)"

    if ($confirmacion -ne "S") {
        Write-Host "Restauracion cancelada."
        exit 0
    }

    # Crear configuracion temporal
    $archivoConfig = Join-Path `
        ([System.IO.Path]::GetTempPath()) `
        ("mongodb-restore-" + [guid]::NewGuid() + ".yml")

    $uriJson = ConvertTo-Json `
        -InputObject ([string]$config.uri) `
        -Compress

    Set-Content `
        -Path $archivoConfig `
        -Value "uri: $uriJson" `
        -Encoding ASCII

    Write-Host ""
    Write-Host "Inicio: $(Get-Date -Format 'dd/MM/yyyy HH:mm:ss')"
    Write-Host ""

    # Medir tiempo de restauracion
    $cronometro = [System.Diagnostics.Stopwatch]::StartNew()

    # Restaurar en una base independiente
    & mongorestore `
        "--config=$archivoConfig" `
        "--nsInclude=biblioteca.*" `
        "--nsFrom=biblioteca.*" `
        "--nsTo=$nombreBD.*" `
        "--stopOnError" `
        "$directorioBackup"

    $codigoSalida = $LASTEXITCODE

    $cronometro.Stop()

    if ($codigoSalida -ne 0) {
        throw "mongorestore finalizo con errores."
    }

    $duracion = $cronometro.Elapsed.TotalSeconds

    Write-Host ""
    Write-Host "========================================"
    Write-Host "RESTAURACION EXITOSA" -ForegroundColor Green
    Write-Host "========================================"

    Write-Host "Base restaurada: $nombreBD"
    Write-Host "Backup utilizado: $FechaBackup"
    Write-Host "Duracion: $([math]::Round($duracion, 2)) segundos"
    Write-Host "Finalizacion: $(Get-Date -Format 'dd/MM/yyyy HH:mm:ss')"

}
catch {
    Write-Host ""
    Write-Host "ERROR DURANTE LA RESTAURACION" -ForegroundColor Red
    Write-Host $_.Exception.Message

    exit 1
}
finally {
    # Eliminar archivo temporal con credenciales
    if ($archivoConfig -and (Test-Path $archivoConfig)) {
        Remove-Item $archivoConfig -Force
    }
}
 #Parámetro	        Función
## --config	        Recupera la configuración de conexión.
## --nsInclude	    Selecciona las colecciones de biblioteca.
## --nsFrom	        Identifica el namespace original.
##  --nsTo	        Redirige los documentos a la base de restauración.
##  --stopOnError	Detiene la restauración ante determinados errores de inserción.