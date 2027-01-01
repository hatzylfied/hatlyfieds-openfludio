param(
    [string]$Compiler = '',
    [switch]$Verify,
    [switch]$Lite,
    [switch]$NoRestore,
    [switch]$AppOnly
)
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    $variant = if ($Lite) { 'lite' } else { 'full' }
    $program = if ($Lite) { 'OpenFludioLite.exe' } else { 'OpenFludio.exe' }
    $artifact = if ($Lite) { 'OpenFludio-Lite' } else { 'OpenFludio' }
    $out = if ($Verify) { "build\test-$variant" } else { "build\$variant" }
    $extra = @()
    if ($NoRestore) { $extra += '--no-restore' }
    if (!$Lite -and !(Test-Path -LiteralPath 'src\Packs\piano.sf2')) {
        throw 'Full requires the complete Library and src/Packs folders. Build with -Lite for the synthesizer edition.'
    }
    $testFlag = $Verify.IsPresent.ToString().ToLowerInvariant()
    dotnet publish src\OpenFludio.csproj -c Release -o $out "-p:VerifyForma=$testFlag" "-p:Lite=$($Lite.IsPresent)" @extra
    if ($LASTEXITCODE) { throw 'Application build failed' }
    $csc = "$env:WINDIR\Microsoft.NET\Framework\v4.0.30319\csc.exe"
    & $csc /nologo /optimize+ /unsafe /platform:x86 /target:winexe /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.Web.Extensions.dll "/out:$out\OpenFludio32.exe" bridge\Legacy.cs
    if ($LASTEXITCODE) { throw '32-bit bridge build failed' }
    if (!$Lite -and ($Verify -or $AppOnly)) {
        New-Item -ItemType Directory -Force "$out\Library" | Out-Null
        Copy-Item -Path 'Library\*' -Destination "$out\Library" -Recurse -Force
    }
    if ($Verify) {
        Copy-Item -LiteralPath tests\verify.js -Destination $out
        Push-Location $out
        try {
            $start = Get-Date
            $process = Start-Process -FilePath "$pwd\$program" -ArgumentList '--verify' -PassThru -Wait
            if ($process.ExitCode -or (Get-Item results.json).LastWriteTime -lt $start) { throw 'Tests did not finish' }
            $report = Get-Content -Raw results.json | ConvertFrom-Json
            $report.results
            if (!$report.results.complete -or $report.errors.Count -or !(Get-Content -Raw plugin.json | ConvertFrom-Json).passed) { throw 'Desktop verification failed' }
        } finally { Pop-Location }
        return
    }
    if ($AppOnly) { return }
    if (!$Compiler) {
        $Compiler = @("$env:LOCALAPPDATA\Programs\Inno Setup 7\ISCC.exe", "C:\Program Files\Inno Setup 7\ISCC.exe", "C:\Program Files (x86)\Inno Setup 6\ISCC.exe") | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
    }
    if (!$Compiler) { throw 'Pass -Compiler with the full path of ISCC.exe' }
    if ($Lite) { & $Compiler /Q /DLite installer\OpenFludio.iss } else { & $Compiler /Q installer\OpenFludio.iss }
    if ($LASTEXITCODE) { throw 'Installer build failed' }
    $installer = Get-Item "dist\$artifact-5.0.0-Setup-x64.exe"
    $stream = $installer.OpenRead()
    try { $hash = [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash($stream)).Replace('-','').ToLowerInvariant() }
    finally { $stream.Dispose() }
    "$hash  $($installer.Name)" | Set-Content -Encoding ASCII "dist\$artifact-5.0.0.sha256"
} finally { Pop-Location }
