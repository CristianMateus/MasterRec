$ErrorActionPreference = 'Stop'
$ttsRoot = Join-Path $PSScriptRoot '.tts'
New-Item -ItemType Directory -Force -Path $ttsRoot | Out-Null

py.exe -3.10 -m pip --disable-pip-version-check install --no-cache-dir --only-binary=:all: --target (Join-Path $ttsRoot 'python') 'piper-tts==1.9.0'
if ($LASTEXITCODE -ne 0) { throw 'Piper necesita Python 3.10 de 64 bits.' }

$source = 'https://huggingface.co/rhasspy/piper-voices/resolve/4a409e3/es/es_MX/ald/medium'
$files = @{
  'es_MX-ald-medium.onnx' = '6CA4B9BC22B3FA19792C212822186FA0F34CB73C1BDCED6BE83E4038AA946E10'
  'es_MX-ald-medium.onnx.json' = 'F0C958EED7D2DE607746A9B3B140F0EAFA9C58AB08EEF472D0105F852ED5D3C4'
  'MODEL_CARD' = '89135C9D70F0B127F1C58E8A227C76B944CA7F3E49CB71F7EFCF09B6FDB09D71'
}
foreach ($name in $files.Keys) {
  $destination = Join-Path $ttsRoot $name
  if ((Test-Path -LiteralPath $destination) -and (Get-FileHash -LiteralPath $destination).Hash -eq $files[$name]) { continue }
  $download = $destination + '.part'
  curl.exe --fail --location --silent --show-error --retry 2 --max-time 120 "$source/$name" --output $download
  if (($LASTEXITCODE -ne 0) -or (Get-FileHash -LiteralPath $download).Hash -ne $files[$name]) {
    throw "La descarga no coincide con la voz esperada: $name."
  }
  Move-Item -LiteralPath $download -Destination $destination -Force
}
Write-Output 'Voz local de Broadcast instalada.'
