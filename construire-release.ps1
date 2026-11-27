# Construit l'APK signé avec ta clé (signature\calendrier-du-temps.keystore).
# Le mot de passe est demandé à chaque fois et n'est écrit dans aucun fichier :
# il passe seulement par une variable d'environnement qui disparaît à la fin du script.
# Usage : powershell -ExecutionPolicy Bypass -File .\construire-release.ps1

param(
    [string]$Cle = 'signature\calendrier-du-temps.keystore',
    [string]$Alias = 'calendrier'
)

$ErrorActionPreference = 'Continue'
Set-Location $PSScriptRoot

function Stop-Erreur([string]$message) {
    Write-Host $message -ForegroundColor Red
    exit 1
}

if (-not (Test-Path $Cle)) { Stop-Erreur "Clé introuvable : $Cle. Crée-la d'abord avec keytool." }
$Cle = (Resolve-Path $Cle).Path

# Outils de signature du SDK Android (version de build-tools la plus récente)
$sdk = $env:ANDROID_HOME
if (-not $sdk) { $sdk = Join-Path $env:LOCALAPPDATA 'Android\Sdk' }
$outils = Get-ChildItem (Join-Path $sdk 'build-tools') -Directory -ErrorAction SilentlyContinue |
    Where-Object { Test-Path (Join-Path $_.FullName 'apksigner.bat') } |
    Sort-Object { [version]($_.Name -replace '[^0-9.].*$', '') } -Descending |
    Select-Object -First 1
if (-not $outils) { Stop-Erreur "apksigner introuvable dans $sdk\build-tools." }
$apksigner = Join-Path $outils.FullName 'apksigner.bat'
$zipalign = Join-Path $outils.FullName 'zipalign.exe'

$secret = Read-Host 'Mot de passe de la clé' -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
try {
    $env:CDT_MDP = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
}

try {
    # 1. Vérifier le mot de passe avant de lancer une longue construction
    & keytool -list -keystore $Cle -alias $Alias -storepass:env CDT_MDP > $null 2> $null
    if ($LASTEXITCODE -ne 0) { Stop-Erreur 'Mot de passe incorrect pour cette clé (ou alias introuvable).' }
    Write-Host 'Mot de passe vérifié.' -ForegroundColor Green

    # 2. Construire l'APK release non signé
    & cordova build android --release
    if ($LASTEXITCODE -ne 0) { Stop-Erreur 'La construction Cordova a échoué.' }

    $dossier = 'platforms\android\app\build\outputs\apk\release'
    $nonSigne = Join-Path $dossier 'app-release-unsigned.apk'
    $aligne = Join-Path $dossier 'app-release-aligne.apk'
    $final = Join-Path $dossier 'app-release.apk'
    if (-not (Test-Path $nonSigne)) { Stop-Erreur "APK non signé introuvable : $nonSigne" }

    # 3. Aligner puis signer
    & $zipalign -p -f 4 $nonSigne $aligne
    if ($LASTEXITCODE -ne 0) { Stop-Erreur "L'alignement de l'APK a échoué." }
    & $apksigner sign --ks $Cle --ks-key-alias $Alias --ks-pass env:CDT_MDP --out $final $aligne
    if ($LASTEXITCODE -ne 0) { Stop-Erreur 'La signature a échoué.' }
    Remove-Item $aligne -Force -ErrorAction SilentlyContinue
    Remove-Item "$final.idsig" -Force -ErrorAction SilentlyContinue

    # 4. Vérifier la signature
    & $apksigner verify $final
    if ($LASTEXITCODE -ne 0) { Stop-Erreur "La vérification de la signature a échoué." }
} finally {
    Remove-Item Env:CDT_MDP -ErrorAction SilentlyContinue
}

Write-Host ''
Write-Host 'APK signé prêt :' -ForegroundColor Green
Write-Host "  $PSScriptRoot\$final"
