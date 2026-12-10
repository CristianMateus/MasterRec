param(
    [string]$SpeechPath,
    [switch]$Ollama
)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$root = (Get-Location).Path
$local = Join-Path $root '.local'
New-Item -ItemType Directory -Path $local -Force | Out-Null
if ($SpeechPath) {
    $speechFile = (Resolve-Path -LiteralPath $SpeechPath).Path
} else {
    $speechFile = Join-Path $local ('speech-' + [guid]::NewGuid().ToString('N') + '.wav')
    Add-Type -AssemblyName System.Speech
    $voice = [System.Speech.Synthesis.SpeechSynthesizer]::new()
    try {
        $voice.SetOutputToWaveFile($speechFile)
        $voice.Rate = -1
        $voice.Speak('Of course, everything is just great. This is a ridiculous glitch. Listen, chat, we went over the hill and saw a house. Then a purple car flew through the wall. Because of course, that is completely normal. What could go wrong?')
    } finally {
        $voice.Dispose()
    }
}
if ($Ollama) { $env:POTAJE_SMOKE_OLLAMA = "1" }
foreach ($tool in 'ffmpeg', 'ffprobe') {
    $path = Join-Path $root ".tools/ffmpeg/bin/$tool.exe"
    if (Test-Path $path) { Set-Item "Env:POTAJE_$($tool.ToUpperInvariant())" $path }
}
$env:POTAJE_SMOKE_MODEL = Join-Path $root 'workspace/models/whisper-base'
$smallModel = Join-Path $root 'workspace/models/whisper-small'
if (Test-Path (Join-Path $smallModel 'model.bin')) { $env:POTAJE_SMOKE_SMALL = $smallModel }
$env:POTAJE_SMOKE_SPEECH = $speechFile
$temp = Join-Path $local ('pytest-' + [guid]::NewGuid().ToString('N'))
& .venv/Scripts/python.exe -m pytest -q -s --tb=short --basetemp $temp
exit $LASTEXITCODE



