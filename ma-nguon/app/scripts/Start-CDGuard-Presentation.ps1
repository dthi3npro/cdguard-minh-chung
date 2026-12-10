$ErrorActionPreference = 'Stop'
$projectDirectory = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
# Prefer the running app so login, data, AI proxy and garden selection stay on the same origin.
try {
    $runningAppStage = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:4198/presentation/controller.html' -TimeoutSec 2
    if ($runningAppStage.StatusCode -eq 200 -and $runningAppStage.Content.Contains('Bàn điều khiển thuyết trình')) {
        Start-Process 'http://127.0.0.1:4198/presentation/controller.html'
        return
    }
} catch { }
$stageServer = Join-Path $projectDirectory 'dist\server.cjs'
$stageBuild = Join-Path $projectDirectory 'dist\presentation\controller.html'
if (-not (Test-Path -LiteralPath $stageBuild)) { throw 'Chưa có bản build. Chạy npm run build tại CDGuard-source rồi mở lại.' }
$stageHealth = 'http://127.0.0.1:4198/presentation/controller.html'
$stageReady = $false
try { $stageReady = (Invoke-WebRequest -UseBasicParsing -Uri $stageHealth -TimeoutSec 2).Content.Contains('Bàn điều khiển thuyết trình') } catch { }
if (-not $stageReady) {
    $nodeCommand = Get-Command node -ErrorAction SilentlyContinue
    $nodeExecutable = if ($nodeCommand) { $nodeCommand.Source } else { 'C:\Program Files\nodejs\node.exe' }
    if (-not (Test-Path -LiteralPath $nodeExecutable)) { throw 'Chưa tìm được Node.js trên máy.' }
    if (-not (Test-Path -LiteralPath $stageServer)) { throw 'Chưa có máy chủ app. Chạy npm run build rồi mở lại.' }
    $previousDemoPort = $env:PORT
    try {
        $env:PORT = '4198'
        Start-Process -FilePath $nodeExecutable -ArgumentList @('dist/server.cjs') -WorkingDirectory $projectDirectory -WindowStyle Hidden
    } finally { $env:PORT = $previousDemoPort }
    for ($stageAttempt = 0; $stageAttempt -lt 40; $stageAttempt++) {
        Start-Sleep -Milliseconds 250
        try { if ((Invoke-WebRequest -UseBasicParsing -Uri $stageHealth -TimeoutSec 1).Content.Contains('Bàn điều khiển thuyết trình')) { $stageReady = $true; break } } catch { }
    }
}
if (-not $stageReady) { throw 'Không mở được máy chủ trình diễn. Kiểm tra cổng 4198; chưa đóng tiến trình nào trên máy.' }
Start-Process 'http://127.0.0.1:4198/presentation/controller.html'
